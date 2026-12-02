package com.bugpassport.shizuku

import android.content.ServiceConnection
import android.content.pm.PackageManager
import com.bugpassport.diagnostics.CapabilityAvailability
import com.bugpassport.diagnostics.CapabilityChecker
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

private class FakeShizukuGateway(
    var installed: Boolean = false,
    var running: Boolean = false,
    var permissionGranted: Boolean = false,
    var fakeUid: Int = 2000,
    var fakeVersion: Int = 13
) : ShizukuGateway {
    override fun isShizukuAppInstalled(): Boolean = installed
    override fun pingBinder(): Boolean = running
    override fun isPreV11(): Boolean = false
    override fun checkSelfPermission(): Int =
        if (permissionGranted) PackageManager.PERMISSION_GRANTED else PackageManager.PERMISSION_DENIED
    override fun shouldShowRequestPermissionRationale(): Boolean = false
    override fun requestPermission(requestCode: Int) {}
    override fun getUid(): Int = fakeUid
    override fun getVersion(): Int = fakeVersion
    override fun bindUserService(connection: ServiceConnection) {}
    override fun unbindUserService(connection: ServiceConnection) {}
}

class ShizukuManagerTest {

    @Test
    fun `reports NOT_INSTALLED when Shizuku app and binder are absent`() {
        val mgr = ShizukuManager(FakeShizukuGateway(installed = false, running = false), registerStaticListeners = false)
        val status = mgr.getStatusSnapshot()
        assertEquals(ShizukuConnectionState.NOT_INSTALLED, status.connectionState)
        assertEquals(PrivilegeLevel.NONE, status.privilegeLevel)
        assertFalse(status.installed)
    }

    @Test
    fun `reports NOT_RUNNING when Shizuku installed but binder stopped`() {
        val mgr = ShizukuManager(FakeShizukuGateway(installed = true, running = false), registerStaticListeners = false)
        val status = mgr.getStatusSnapshot()
        assertEquals(ShizukuConnectionState.NOT_RUNNING, status.connectionState)
        assertTrue(status.installed)
        assertFalse(status.running)
    }

    @Test
    fun `reports ADB_SHELL privilege when authorized with UID 2000`() {
        val mgr = ShizukuManager(
            FakeShizukuGateway(installed = true, running = true, permissionGranted = true, fakeUid = 2000),
            registerStaticListeners = false
        )
        val status = mgr.getStatusSnapshot()
        assertEquals(ShizukuConnectionState.AUTHORIZED, status.connectionState)
        assertEquals(PrivilegeLevel.ADB_SHELL, status.privilegeLevel)
        assertEquals(2000, status.uid)

        val caps = CapabilityChecker(null).evaluate(status, hasReadLogsPermission = false, hasQueryAllPackages = true)
        val sysLog = caps.first { it.id == "SYSTEM_LOGCAT" }
        val dmesg = caps.first { it.id == "KERNEL_DMESG" }
        assertEquals(CapabilityAvailability.AVAILABLE, sysLog.availability)
        assertEquals(CapabilityAvailability.UNAVAILABLE, dmesg.availability)
    }

    @Test
    fun `reports ROOT privilege and enables dmesg when UID is 0`() {
        val mgr = ShizukuManager(
            FakeShizukuGateway(installed = true, running = true, permissionGranted = true, fakeUid = 0),
            registerStaticListeners = false
        )
        val status = mgr.getStatusSnapshot()
        assertEquals(PrivilegeLevel.ROOT, status.privilegeLevel)

        val caps = CapabilityChecker(null).evaluate(status, hasReadLogsPermission = false, hasQueryAllPackages = true)
        val dmesg = caps.first { it.id == "KERNEL_DMESG" }
        assertEquals(CapabilityAvailability.AVAILABLE, dmesg.availability)
    }

    @Test
    fun `privileged command fails safely when Shizuku unavailable`() = runBlocking {
        val mgr = ShizukuManager(FakeShizukuGateway(installed = false, running = false), registerStaticListeners = false)
        val res = mgr.executePrivilegedCommand(DiagnosticCommandId.LOGCAT_SNAPSHOT)
        assertFalse(res.executedWithShizuku)
        assertTrue(res.exitCode < 0)
        assertTrue(res.output.contains("SHIZUKU_UNAVAILABLE"))
    }
}
