# Upstream attribution

This package vendors the particle morph engine from [mmdalipour/particle-morph](https://github.com/mmdalipour/particle-morph), originally authored by Mohammad Alipour and licensed under MIT. The upstream source and copyright notice are retained in this package.

SIDON-specific integration changes are limited to React 19 / React Three Fiber 9 compatibility metadata, Vite GLSL raw imports, an optional controlled `progress` input for runtime-driven morphs, damped progress transitions, and container-relative canvas layout. Particle geometry generation, morph shader logic, per-particle animation, glow, and shape generation remain sourced from upstream.
