# ProcessSandbox: Project Guide

## What this is

A .NET library that runs code the host does not trust (legacy COM objects, native DLLs, leaky or crash-prone
assemblies) in pooled worker processes, behind a proxy of the host's own interface. Workers are recycled on memory,
handle and call-count limits, and a crash in a worker never takes down the host. Published to nuget.org as
`ProcessSandbox.Runner`, `ProcessSandbox.Abstractions` and `ProcessSandbox.Worker`. It does not sandbox for security
in the OS sense: a worker runs as the same user as the host.

Engineering standards (security, simplicity, testing, change flow, docs, writing style) are in
[jonnymuir/engineering-standards](https://github.com/jonnymuir/engineering-standards/blob/main/STANDARDS.md).
Follow them; this file adds only what is specific to this repo.

## Projects

| Project | Purpose |
|---|---|
| `src/ProcessSandbox` | The host side, packed as `ProcessSandbox.Runner`: pool, worker lifecycle, proxy |
| `src/ProcessSandbox.Abstractions` | Shared contracts, messages and the named-pipe IPC (`netstandard2.0`) |
| `src/ProcessSandbox.Worker` | The worker executable, packed from its `.nuspec` for net48 (32-bit), net8.0 and net10.0 |
| `src/tutorials/ComSandboxDemo` | The COM demo: `AzureSandboxHost` is the public live demo, `SimpleCom` its native objects |
| `src/tutorials/ProcessSandboxDemo` | The console tutorial from `Tutorial.md` |
| `tests/ProcessSandbox.Tests` | Unit tests |
| `tests/ProcessSandbox.Integration.Tests` | End-to-end tests that start real workers; some run on Windows only |

The tutorials reference the published packages, not the projects, so they show what a user gets.

## Build and test

```bash
dotnet build ProcessSandbox.sln
dotnet test ProcessSandbox.sln
node scripts/check-policies.mjs
node scripts/check-doc-links.mjs
```

Everything builds on macOS and Linux. CI builds and tests on Windows, which the COM paths, the 32-bit worker and
the Free Pascal demo objects need.

## Releasing

A `v{version}` tag runs `.github/workflows/package-release.yml`, which tests on Windows, packs the three packages and
publishes them with NuGet Trusted Publishing (no stored key), then creates the GitHub Release. Before tagging, bump
`VersionPrefix` in `Directory.Build.props` and `<version>` in `src/ProcessSandbox.Worker/ProcessSandbox.Worker.nuspec`
to the same value and add the `CHANGELOG.md` entry; the workflow fails if either version differs from the tag.

## Rules specific to this repo

- **Everything a worker sends back is untrusted input.** Read and write every message and value crossing the pipe
  with `SerializationHelper.Options` (MessagePack `UntrustedData`); never call `MessagePackSerializer` without it.
- `Abstractions` targets `netstandard2.0` and the worker targets `net48`: no API newer than both may appear there.
- The namespace `ProcessSandBox.Abstractions.IPC` (capital B) is public API; renaming it waits for a major version.
