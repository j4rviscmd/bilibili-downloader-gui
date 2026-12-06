# Build environment for Anthropic's oss-scanner (red.anthropic.com/oss-scanner).
# CONSTRAINT: the scanner builds this image with network access, then audits
# the project offline — every dependency (apt, npm, crates) must be fetched
# by these RUN layers.
# Why this dep list: mirrors .github/workflows/ci.yml rust jobs (ubuntu-latest,
# Node 24, Rust stable, same Tauri apt packages) so the audited build matches
# what CI validates.
# Why pinned toolchains (digest / SHA256 instead of `curl | bash` setup
# scripts): the base image and both toolchains are verified before use, so
# the audited build is reproducible (Scorecard Pinned-Dependencies). Bump =
# new version + new hashes from nodejs.org/dist/v<ver>/SHASUMS256.txt and
# static.rust-lang.org/dist/<file>.sha256.
FROM ubuntu:24.04@sha256:562111b88caa79c71391c0c4d3c2114a7d5c35915c20561fd893cb1e07929e6b

ARG NODE_VERSION=24.23.0
ARG RUST_VERSION=1.100.1

ENV DEBIAN_FRONTEND=noninteractive \
    RUSTFLAGS="-C force-frame-pointers=yes"

RUN apt-get update && apt-get install -y --no-install-recommends \
        build-essential \
        ca-certificates \
        curl \
        git \
        pkg-config \
        libssl-dev \
        libwebkit2gtk-4.1-dev \
        libappindicator3-dev \
        librsvg2-dev \
        patchelf \
        xz-utils \
        libdbus-1-dev \
        libglib2.0-dev \
    && rm -rf /var/lib/apt/lists/*

# Node 24 (package.json engines: node >=24.22.1, npm >=10): official tarball
# from nodejs.org, SHA256 verified before extracting (per build architecture).
RUN set -eu; \
    case "$(dpkg --print-architecture)" in \
      amd64) node_arch=x64;   node_sha256=2fc22187ff0f84142061112bb34fa8e1f5161172f0735b8aa98ba45917fa2369 ;; \
      arm64) node_arch=arm64; node_sha256=2887a787e600588c0bac69748f8544b5627aff1e6957634225e6f59940297d7b ;; \
      *) echo "unsupported architecture: $(dpkg --print-architecture)" >&2; exit 1 ;; \
    esac; \
    curl -fsSL -o /tmp/node.tar.xz \
      "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-${node_arch}.tar.xz"; \
    echo "${node_sha256}  /tmp/node.tar.xz" | sha256sum -c -; \
    tar -xJf /tmp/node.tar.xz -C /usr/local --strip-components=1; \
    rm -f /tmp/node.tar.xz; \
    node --version; npm --version

# Rust (ci.yml uses stable): official standalone installer tarball from
# static.rust-lang.org, SHA256 verified before extracting (per build
# architecture). Installs under /usr/local instead of rustup's ~/.cargo.
RUN set -eu; \
    case "$(dpkg --print-architecture)" in \
      amd64) rust_target=x86_64-unknown-linux-gnu;  rust_sha256=cf0d1dc00dbccc0bc63ec0bdb3da8bafe3e969cb3fbfa36dc5e6205467a50fea ;; \
      arm64) rust_target=aarch64-unknown-linux-gnu; rust_sha256=480fe52727ce7372f0b2597c24e462bb3f25d1dc534a05c3e003cf7254e69153 ;; \
      *) echo "unsupported architecture: $(dpkg --print-architecture)" >&2; exit 1 ;; \
    esac; \
    rust_pkg="rust-${RUST_VERSION}-${rust_target}"; \
    curl -fsSL -o "/tmp/${rust_pkg}.tar.xz" \
      "https://static.rust-lang.org/dist/${rust_pkg}.tar.xz"; \
    echo "${rust_sha256}  /tmp/${rust_pkg}.tar.xz" | sha256sum -c -; \
    tar -xJf "/tmp/${rust_pkg}.tar.xz" -C /tmp; \
    "/tmp/${rust_pkg}/install.sh" --prefix=/usr/local --disable-ldconfig \
      --components=rustc,rust-std-${rust_target},cargo; \
    rm -rf "/tmp/${rust_pkg}" "/tmp/${rust_pkg}.tar.xz"; \
    rustc --version; cargo --version

# scanner contract: the checkout lives inside the image, at /src
COPY . /src
WORKDIR /src

# Frontend: install deps, type-check, bundle
RUN npm ci
RUN npm run build

# Rust backend: compile with debug info (debug profile default)
WORKDIR /src/src-tauri
RUN cargo build

# Tests: run for signal, but a failure must not abort the audit build
# (oss-scanner template convention)
RUN cargo test || echo "WARNING: cargo test reported failures"
WORKDIR /src
# `npm test` is vitest watch mode; run-once here
RUN npx vitest run || echo "WARNING: vitest reported failures"
