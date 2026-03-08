# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.0.2] - 2026-03-08

### Added

- README with installation, setup, usage, and full API documentation

### Removed

- Global CSS file (`src/lib/styles/global.css`) that was inadvertently shipping body and heading styles along with Inter font imports — the library no longer injects any global styles

## [0.0.1] - 2026-03-08

### Added

- Initial release
- Physics-based spring animation for toast entry, expansion, and exit
- `Toaster` component with `position`, `offset`, `options`, and `theme` props
- `svileo` API: `show`, `success`, `error`, `warning`, `info`, `action`, `promise`, `dismiss`, `clear`
- Six toast states: `success`, `error`, `warning`, `info`, `loading`, `action`
- Six position options: `top-left`, `top-center`, `top-right`, `bottom-left`, `bottom-center`, `bottom-right`
- `autopilot` mode for automatic expand/collapse behaviour
- Custom `icon` and `description` Snippet support
- Inline action `button` support
- Per-toast and global style overrides via `styles` prop
- Custom `fill` colour per toast
- Configurable `roundness` per toast
- Light, dark, and system `theme` support
- TypeScript types exported: `SvileoOptions`, `SvileoButton`, `SvileoPosition`, `SvileoState`, `SvileoStyles`
