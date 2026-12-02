package com.bugpassport.shizuku

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.content.pm.PackageManager
import android.os.IBinder
import android.os.RemoteException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import rikka.shizuku.Shizuku
import java.util.concurrent.CopyOnWriteArraySet

/**
 * Abstraction over Shizuku static API so [ShizukuManager] can be unit-tested cleanly on JVM.
 */
interface ShizukuGateway {
    fun isShizukuAppInstalled(): Boolean
    fun pingBinder(): Boolean
    fun isPreV11(): Boolean
    fun checkSelfPermission(): Int
    fun shouldShowRequestPermissionRationale(): Boolean
    fun requestPermission(requestCode: Int)
    fun getUid(): Int
    fun getVersion(): Int
    fun bindUserService(connection: ServiceConnection)
    fun unbindUserService(connection: ServiceConnection)
    fun openShizukuApp(): Boolean = false
}

class AndroidShizukuGateway(private val context: Context) : ShizukuGateway {

    private fun userServiceArgs(): Shizuku.UserServiceArgs =
        Shizuku.UserServiceArgs(
            ComponentName(context.packageName, PrivilegeDiagUserService::class.java.name)
        )
            .daemon(false)
            .processNameSuffix("shizuku_diag")
            .debuggable(false)
            .version(1)

    override fun isShizukuAppInstalled(): Boolean {
        return try {
            context.packageManager.getPackageInfo("moe.shizuku.privileged.api", 0)
            true
        } catch (_: PackageManager.NameNotFoundException) {
            false
        } catch (_: Exception) {
            false
        }
    }

    override fun openShizukuApp(): Boolean {
        return try {
            val launch = context.packageManager.getLaunchIntentForPackage("moe.shizuku.privileged.api")
                ?: return false
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(launch)
            true
        } catch (_: Exception) {
            false
        }
    }

    override fun pingBinder(): Boolean = try {
        Shizuku.pingBinder()
    } catch (_: Throwable) {
        false
    }

    override fun isPreV11(): Boolean = try {
        Shizuku.isPreV11()
    } catch (_: Throwable) {
        false
    }

    override fun checkSelfPermission(): Int = try {
        Shizuku.checkSelfPermission()
    } catch (_: Throwable) {
        PackageManager.PERMISSION_DENIED
    }

    override fun shouldShowRequestPermissionRationale(): Boolean = try {
        Shizuku.shouldShowRequestPermissionRationale()
    } catch (_: Throwable) {
        false
    }

    override fun requestPermission(requestCode: Int) {
        Shizuku.requestPermission(requestCode)
    }

    override fun getUid(): Int = Shizuku.getUid()

    override fun getVersion(): Int = Shizuku.getVersion()

    override fun bindUserService(connection: ServiceConnection) {
        Shizuku.bindUserService(userServiceArgs(), connection)
    }

    override fun unbindUserService(connection: ServiceConnection) {
        try {
            Shizuku.unbindUserService(userServiceArgs(), connection, true)
        } catch (_: Throwable) {
            // Safe cleanup when Shizuku already died
        }
    }
}

data class CommandExecutionResult(
    val exitCode: Int,
    val output: String,
    val executedWithShizuku: Boolean
)

class ShizukuManager(
    private val gateway: ShizukuGateway,
    private val registerStaticListeners: Boolean = true
) {
    companion object {
        private const val PERMISSION_REQUEST_CODE = 4201
        private const val BIND_FAILURE_COOLDOWN_MS = 8_000L
    }

    private val statusListeners = CopyOnWriteArraySet<(ShizukuStatusSnapshot) -> Unit>()
    private val bindMutex = Mutex()
    private val permMutex = Mutex()

    @Volatile
    private var userService: IPrivilegeDiagService? = null

    @Volatile
    private var serviceBound: Boolean = false

    @Volatile
    private var permissionDeniedExplicitly: Boolean = false

    @Volatile
    private var lastBindFailureAtMs: Long = 0L

    @Volatile
    private var pendingPermissionDeferred: CompletableDeferred<ShizukuStatusSnapshot>? = null

    @Volatile
    private var pendingBindDeferred: CompletableDeferred<Boolean>? = null

    private val serviceConnection = object : ServiceConnection {
        override fun onServiceConnected(name: ComponentName?, binder: IBinder?) {
            if (binder != null && binder.pingBinder()) {
                userService = IPrivilegeDiagService.Stub.asInterface(binder)
                serviceBound = true
                lastBindFailureAtMs = 0L
                pendingBindDeferred?.complete(true)
                pendingBindDeferred = null
                notifyListeners()
            } else {
                userService = null
                serviceBound = false
                pendingBindDeferred?.complete(false)
                pendingBindDeferred = null
                notifyListeners()
            }
        }

        override fun onServiceDisconnected(name: ComponentName?) {
            userService = null
            serviceBound = false
            pendingBindDeferred?.complete(false)
            pendingBindDeferred = null
            notifyListeners()
        }
    }

    private val binderReceivedListener = Shizuku.OnBinderReceivedListener {
        permissionDeniedExplicitly = false
        lastBindFailureAtMs = 0L
        val snapshot = getStatusSnapshot()
        if (snapshot.connectionState == ShizukuConnectionState.AUTHORIZED && !serviceBound) {
            safeBindService()
        }
        notifyListeners()
    }

    private val binderDeadListener = Shizuku.OnBinderDeadListener {
        userService = null
        serviceBound = false
        pendingBindDeferred?.complete(false)
        pendingBindDeferred = null
        notifyListeners()
    }

    private val permissionResultListener =
        Shizuku.OnRequestPermissionResultListener { requestCode, grantResult ->
            if (requestCode == PERMISSION_REQUEST_CODE) {
                val granted = grantResult == PackageManager.PERMISSION_GRANTED
                permissionDeniedExplicitly = !granted
                lastBindFailureAtMs = 0L
                if (granted) {
                    safeBindService()
                }
                val snapshot = getStatusSnapshot()
                pendingPermissionDeferred?.complete(snapshot)
                pendingPermissionDeferred = null
                notifyListeners()
            }
        }

    init {
        if (registerStaticListeners) {
            try {
                Shizuku.addBinderReceivedListenerSticky(binderReceivedListener)
                Shizuku.addBinderDeadListener(binderDeadListener)
                Shizuku.addRequestPermissionResultListener(permissionResultListener)
            } catch (_: Throwable) {
                // Ignored in non-Android unit test environments
            }
        }
    }

    fun openShizukuApp(): Boolean = gateway.openShizukuApp()

    fun refreshOnHostResume() {
        val snapshot = getStatusSnapshot()
        if (snapshot.connectionState == ShizukuConnectionState.AUTHORIZED) {
            pendingPermissionDeferred?.complete(snapshot)
            pendingPermissionDeferred = null
            if (!serviceBound) {
                lastBindFailureAtMs = 0L
                safeBindService()
            }
        } else {
            // If user returned to Bug Passport without granting, do not leave UI hanging for 30s
            pendingPermissionDeferred?.let { deferred ->
                deferred.complete(snapshot)
                pendingPermissionDeferred = null
            }
        }
        notifyListeners()
    }

    fun addStatusListener(listener: (ShizukuStatusSnapshot) -> Unit) {
        statusListeners.add(listener)
    }

    fun removeStatusListener(listener: (ShizukuStatusSnapshot) -> Unit) {
        statusListeners.remove(listener)
    }

    private fun notifyListeners() {
        val snapshot = getStatusSnapshot()
        statusListeners.forEach { it(snapshot) }
    }

    fun getStatusSnapshot(): ShizukuStatusSnapshot {
        val now = System.currentTimeMillis()
        val running = gateway.pingBinder()
        val installed = running || gateway.isShizukuAppInstalled()

        if (!installed) {
            return ShizukuStatusSnapshot(
                installed = false,
                running = false,
                permissionGranted = false,
                connectionState = ShizukuConnectionState.NOT_INSTALLED,
                privilegeLevel = PrivilegeLevel.NONE,
                uid = null,
                shizukuVersion = null,
                serviceBound = false,
                lastCheckedAt = now,
                statusDetail = "Shizuku is not installed. Standard local diagnostics remain available."
            )
        }

        if (!running) {
            userService = null
            serviceBound = false
            return ShizukuStatusSnapshot(
                installed = true,
                running = false,
                permissionGranted = false,
                connectionState = ShizukuConnectionState.NOT_RUNNING,
                privilegeLevel = PrivilegeLevel.NONE,
                uid = null,
                shizukuVersion = null,
                serviceBound = false,
                lastCheckedAt = now,
                statusDetail = "Shizuku is installed but the binder service is not running. Start Shizuku via Wireless Debugging."
            )
        }

        val version = try { gateway.getVersion() } catch (_: Throwable) { null }
        if (gateway.isPreV11()) {
            return ShizukuStatusSnapshot(
                installed = true,
                running = true,
                permissionGranted = false,
                connectionState = ShizukuConnectionState.NOT_RUNNING,
                privilegeLevel = PrivilegeLevel.NONE,
                uid = null,
                shizukuVersion = version,
                serviceBound = false,
                lastCheckedAt = now,
                statusDetail = "Shizuku version is older than v11 and unsupported. Please update Shizuku."
            )
        }

        val granted = gateway.checkSelfPermission() == PackageManager.PERMISSION_GRANTED
        if (!granted) {
            val state = if (permissionDeniedExplicitly) {
                ShizukuConnectionState.PERMISSION_DENIED
            } else {
                ShizukuConnectionState.PERMISSION_REQUIRED
            }
            return ShizukuStatusSnapshot(
                installed = true,
                running = true,
                permissionGranted = false,
                connectionState = state,
                privilegeLevel = PrivilegeLevel.NONE,
                uid = null,
                shizukuVersion = version,
                serviceBound = false,
                lastCheckedAt = now,
                statusDetail = if (state == ShizukuConnectionState.PERMISSION_DENIED) {
                    "Shizuku permission was denied or revoked. Authorize Bug Passport in Shizuku to access system logs."
                } else {
                    "Shizuku is running. Tap Request Shizuku Authorization to enable elevated diagnostics."
                }
            )
        }

        val uid = try { gateway.getUid() } catch (_: Throwable) { null }
        val privilege = when (uid) {
            0 -> PrivilegeLevel.ROOT
            2000 -> PrivilegeLevel.ADB_SHELL
            else -> PrivilegeLevel.ADB_SHELL
        }

        return ShizukuStatusSnapshot(
            installed = true,
            running = true,
            permissionGranted = true,
            connectionState = ShizukuConnectionState.AUTHORIZED,
            privilegeLevel = privilege,
            uid = uid,
            shizukuVersion = version,
            serviceBound = serviceBound,
            lastCheckedAt = now,
            statusDetail = when (privilege) {
                PrivilegeLevel.ROOT -> "Shizuku authorized with Root privileges (UID 0)."
                PrivilegeLevel.ADB_SHELL -> "Shizuku authorized with ADB Shell privileges (UID ${uid ?: 2000})."
                PrivilegeLevel.NONE -> "Shizuku authorized."
            }
        )
    }

    suspend fun requestPermission(): ShizukuStatusSnapshot = permMutex.withLock {
        val current = getStatusSnapshot()
        if (!current.running || current.connectionState == ShizukuConnectionState.AUTHORIZED) {
            if (current.connectionState == ShizukuConnectionState.AUTHORIZED && !serviceBound) {
                ensureServiceBound()
            }
            return getStatusSnapshot()
        }

        val deferred = CompletableDeferred<ShizukuStatusSnapshot>()
        pendingPermissionDeferred = deferred
        try {
            gateway.requestPermission(PERMISSION_REQUEST_CODE)
        } catch (_: Throwable) {
            pendingPermissionDeferred = null
            return getStatusSnapshot()
        }

        val resolved = withTimeoutOrNull(15_000L) { deferred.await() } ?: getStatusSnapshot()
        if (resolved.connectionState == ShizukuConnectionState.AUTHORIZED && !resolved.serviceBound) {
            ensureServiceBound()
        }
        return getStatusSnapshot()
    }

    suspend fun reconnect(): ShizukuStatusSnapshot {
        lastBindFailureAtMs = 0L
        val snapshot = getStatusSnapshot()
        if (snapshot.connectionState == ShizukuConnectionState.AUTHORIZED) {
            ensureServiceBound()
        }
        val refreshed = getStatusSnapshot()
        notifyListeners()
        return refreshed
    }

    private fun safeBindService() {
        try {
            gateway.bindUserService(serviceConnection)
        } catch (_: Throwable) {
            serviceBound = false
            pendingBindDeferred?.complete(false)
            pendingBindDeferred = null
        }
    }

    suspend fun ensureServiceBound(): Boolean = bindMutex.withLock {
        val current = getStatusSnapshot()
        if (current.connectionState != ShizukuConnectionState.AUTHORIZED) {
            return false
        }
        val existingSvc = userService
        if (serviceBound && existingSvc != null && existingSvc.asBinder().pingBinder()) {
            return true
        }
        userService = null
        serviceBound = false

        val now = System.currentTimeMillis()
        if (now - lastBindFailureAtMs < BIND_FAILURE_COOLDOWN_MS) {
            return false
        }

        val deferred = CompletableDeferred<Boolean>()
        pendingBindDeferred = deferred
        safeBindService()
        val ok = withTimeoutOrNull(3_500L) { deferred.await() } ?: false
        if (!ok) {
            lastBindFailureAtMs = System.currentTimeMillis()
            pendingBindDeferred = null
        }
        return ok
    }

    suspend fun executePrivilegedCommand(
        commandId: DiagnosticCommandId,
        argsJson: String = "{}"
    ): CommandExecutionResult = withContext(Dispatchers.IO) {
        val spec = DiagnosticCommandRegistry.specs[commandId]
            ?: throw SecurityException("Unregistered command: $commandId")

        if (spec.requiresShizuku) {
            val bound = ensureServiceBound()
            val svc = userService
            if (!bound || svc == null) {
                return@withContext CommandExecutionResult(
                    exitCode = -10,
                    output = "SHIZUKU_UNAVAILABLE: Service is not authorized or bound.",
                    executedWithShizuku = false
                )
            }
            return@withContext try {
                val holder = arrayOf("")
                val code = svc.executeCommand(commandId.name, argsJson, holder)
                CommandExecutionResult(
                    exitCode = code,
                    output = holder[0],
                    executedWithShizuku = true
                )
            } catch (re: RemoteException) {
                userService = null
                serviceBound = false
                lastBindFailureAtMs = System.currentTimeMillis()
                CommandExecutionResult(
                    exitCode = -11,
                    output = "SHIZUKU_UNAVAILABLE: Binder IPC failed (${re.javaClass.simpleName}).",
                    executedWithShizuku = false
                )
            } catch (t: Throwable) {
                CommandExecutionResult(
                    exitCode = -12,
                    output = "SHIZUKU_IPC_ERROR: ${t.message ?: t.javaClass.simpleName}",
                    executedWithShizuku = false
                )
            }
        }

        // Local unprivileged allowlisted execution
        val validated = DiagnosticCommandRegistry.validateAndBuild(commandId.name, argsJson)
        val proc = ProcessBuilder(validated.argv).redirectErrorStream(true).start()
        val output = proc.inputStream.bufferedReader().use { it.readText() }
        val exit = proc.waitFor()
        CommandExecutionResult(exitCode = exit, output = output, executedWithShizuku = false)
    }

    fun dispose() {
        if (serviceBound) {
            gateway.unbindUserService(serviceConnection)
            serviceBound = false
            userService = null
        }
        if (registerStaticListeners) {
            try {
                Shizuku.removeBinderReceivedListener(binderReceivedListener)
                Shizuku.removeBinderDeadListener(binderDeadListener)
                Shizuku.removeRequestPermissionResultListener(permissionResultListener)
            } catch (_: Throwable) {
                // Safe cleanup
            }
        }
    }
}
