# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [2.0.0] - 2026-12-20

### Removed (breaking)
- Dropped the `net8.0` target from `ProcessSandbox` and the .NET 8 worker from `ProcessSandbox.Worker`. .NET 8 left Microsoft support on 10 November 2026. The packages now ship `net10.0` (current LTS) and `net48`. Hosts on .NET 8 should move to .NET 10, or stay on 1.0.x.

### Deprecated
- `DotNetVersion.Net8_0` is marked `[Obsolete]` and now runs the .NET 10 worker. It is kept so existing code still compiles and will be removed in a future major version.

## [1.0.9] - 2026-12-19

### Security
- MessagePack 3.1.4 → 3.1.12 (GHSA-vh6j-jc39-fggf). A crafted message with a deeply nested unknown field could crash the host process with an uncatchable stack overflow.
- All IPC serialisation now uses `MessagePackSecurity.UntrustedData` (collision-resistant hashing, depth cap).
- Microsoft.Extensions.Logging 10.0.0 → 10.0.16 and SourceLink 8.0.0 → 10.0.405, clearing the System.Text.Json and Microsoft.Build.Tasks.Git advisories.

### Changed
- Packages are now published from a version tag through NuGet Trusted Publishing.
