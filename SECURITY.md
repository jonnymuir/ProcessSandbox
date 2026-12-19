# Security policy

## Reporting a vulnerability

Please report vulnerabilities privately through
[GitHub's private vulnerability reporting](https://github.com/jonnymuir/ProcessSandbox/security/advisories/new),
not in a public issue or pull request. Include the version, what an attacker can do, and the steps
to reproduce it.

This is a solo-maintained project, so reports are answered as soon as possible rather than against
a fixed timescale. Fixes are credited in the advisory unless you'd rather not be named.

## Supported versions

Only the latest release receives security fixes.

## Scope

In scope:

- The published packages: `ProcessSandbox.Runner`, `ProcessSandbox.Abstractions` and `ProcessSandbox.Worker`.
- Anything a worker can do to its host through the IPC channel, such as crashing it, exhausting its resources or
  corrupting its state. Worker output is treated as untrusted.
- The public COM demo host in `src/tutorials/ComSandboxDemo/AzureSandboxHost`.

Out of scope:

- Isolation between a worker and the rest of the machine. Workers run as the same user as the host; ProcessSandbox
  contains crashes and leaks, it is not an operating-system security boundary.
- The console tutorial in `src/tutorials/ProcessSandboxDemo`, which never ships.
