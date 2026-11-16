# Windows shell integration

OrangeFox uses its own installation directory, application identity, icons,
ProgIDs and capabilities. Firefox registrations are preserved.

| Component | OrangeFox identity |
| --- | --- |
| Executable | `orangefox.exe` |
| Default directory | `Program Files\OrangeFox` |
| Application registration | `OrangeFox-<install hash>` |
| File and URL classes | `OrangeFoxHTML-<hash>`, `OrangeFoxURL-<hash>`, `OrangeFoxPDF-<hash>` |
| Taskbar and Jump Lists | AUMID derived from the installation path |

On Windows 8/8.1, default application settings open native Default Programs.
The user selects associations through Windows. Installation and removal operate
on the matching OrangeFox installation.

Windows 8/8.1 notifications use the original desktop WinRT toast templates and
a Start Menu shortcut with the application's AUMID. Newer notification and
sharing interfaces are detected separately. Windows 7 uses browser notifications.

The updater is disabled. New versions are installed manually.
`Prepare-Windows81Runtime.ps1` stages app-local Microsoft runtime files before
packaging.

For diagnostics, run `Zkontrolovat-integraci.cmd`. The collection script saves
registrations, shortcuts and notification capabilities as JSON. See the
[integration instructions](../windows81/INTEGRACE-CTI-ME.txt).
