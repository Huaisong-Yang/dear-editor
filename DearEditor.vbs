Option Explicit
Dim fso, shell, dir
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
shell.CurrentDirectory = dir

On Error Resume Next
shell.Run "pyw -3 local_server.py --auto-exit", 0, False
If Err.Number <> 0 Then
    Err.Clear
    shell.Run "pythonw local_server.py --auto-exit", 0, False
    If Err.Number <> 0 Then
        MsgBox "Could not start Dear Editor." & vbCrLf & "Install Python 3 or run DearEditor.cmd to see details.", vbExclamation, "Dear Editor"
    End If
End If
On Error GoTo 0
