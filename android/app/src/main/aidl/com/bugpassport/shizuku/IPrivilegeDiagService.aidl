package com.bugpassport.shizuku;

interface IPrivilegeDiagService {
    int getUid();
    int executeCommand(String commandId, String argsJson, out String[] outputHolder);
    void cancelActiveCommand(String executionKey);
    void destroy();
}
