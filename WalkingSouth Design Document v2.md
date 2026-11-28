# WalkingSouth: Design Document v2

Status: Draft, replaces NetMesh Studio v1.2. License: AGPL-3.0 (code), permissive license for the YAML spec. Author: solo project.

## 1. Vision

WalkingSouth is a free, open-source, browser-based network sandbox that emulates networking from Layer 2 to Layer 7. Users drag workstations, switches, routers, and firewalls onto a canvas, cable them together, configure them, and watch real protocol behavior happen: ARP, ICMP, UDP, TCP, DHCP, DNS, NAT, and eventually TLS. It is a sandbox first, in the spirit of Cisco Packet Tracer. Lessons and grading are out of scope for now.

Core idea: every protocol is implemented as correct default behavior plus user-overridable policy. Users discover attacks themselves (for example ARP spoofing) by changing how a host responds, rather than by clicking a prebuilt attack button.

## 2. Goals

1. A working L2 to L7 emulator that runs entirely in the browser with no backend and no hosting cost.
2. Accurate protocol behavior: real state machines, real timers, real headers. Accurate without modeling physical-layer details.
3. Explicit, realistic device model: named interfaces, cables between interfaces, per-device tables.
4. Discoverable security learning: protocol behavior is configurable, so attacks emerge from misconfiguration or tampering.
5. Deterministic simulation: the same topology and seed give the same result, which enables pause, step, speed control, and rewind.
6. Open formats: topologies are YAML, the spec is public, and anyone can share a lab through a public GitHub repo.
7. Engine as a pure library, so a native headless build can run huge labs on powerful machines later.

## 3. Non-goals (for now)

- Guided lessons, quizzes, grading, assertions, accounts, or analytics.
- Wi-Fi and wireless.
- Dynamic routing (RIP, OSPF, BGP).
- VLANs, trunking, and STP (planned later).
- Packet-level animation and header inspection (planned later).
- A per-host terminal (planned later).
- Private repo support, multi-user collaboration, a backend of any kind.
- User scripting inside machines, and arbitrary user-hosted websites (far future).
- IPv6 in v1, but the address types must not assume IPv4 only.
- Real security: simulated cryptography uses seeded randomness and must be clearly labeled as not secure.

## 4. Key design principles

- **Deterministic discrete-event core.** A virtual clock and a priority queue ordered by (time, sequence number). Seeded PRNG for all randomness. No wall-clock time inside the engine.
- **Policy hooks over hardcoding.** Each protocol exposes overridable behavior (for example the ARP reply policy: normal, reply to all, reply with chosen MAC, never reply, send gratuitous ARP). Build this into the first line of ARP code.
- **Engine knows only interfaces, links, and broadcast domains.** LAN boxes on the canvas are a UI grouping with a name and a subnet mask used for addressing help. Segmentation is real only because of how the user wires and configures devices. The DMZ and Internet boxes carry no special engine behavior.
- **Explicit interfaces.** Devices have named ports (eth0, eth1, and so on). A cable connects two interfaces. MAC learning is per port, and routers get one interface per subnet.
- **Engine is a library with no UI or platform code.** It is driven by a command/event API and emits state snapshots. No global mutable state, so regional parallelism stays possible later.
- **Snapshots for rewind.** Periodic state snapshots plus the deterministic event log give scrubbing backward.

## 5. Architecture

- **Engine (Rust):** virtual clock, event queue, device models, protocol stacks. Compiled to WebAssembly and run in a Web Worker.
- **UI (React + Vite + TypeScript):** canvas, device menus, tables, time controls. It talks to the worker by message passing.
- **Boundary:** the UI sends commands (add device, connect, configure, play, pause, step, seek, set speed). The engine sends batched snapshots and an event log.
- **Persistence:** topology saved as YAML. Autosave goes to IndexedDB. Manual save is a file download, and the user commits it to their own Git repo. Loading from a public GitHub repo uses a plain URL such as ?repo=owner/name&path=file.yaml, fetched client-side. Undo/redo is an in-app command stack.
- **Hosting:** static (Cloudflare Pages, Netlify, or GitHub Pages). Browser WASM multithreading is not needed in v1.

## 6. Technology decisions

| Area | Choice | Reason |
| --- | --- | --- |
| Engine language | Rust | Enums and exhaustive matching suit protocol state machines. Good WASM tooling. |
| WASM bridge | wasm-bindgen / wasm-pack | Mature, simple build. |
| Frontend | React + Vite + TypeScript | Familiar ecosystem. |
| Canvas | React Flow (or similar) | Node and edge editing out of the box. |
| State (UI) | Zustand | Lightweight. Engine owns the real state. |
| Serialization | serde + YAML crates in Rust, schema validation | One source of truth for the format. |
| Testing | cargo test with golden event-log tests, Playwright for a few UI flows | Determinism makes golden traces possible. |
| Crypto (much later) | RustCrypto crates (AES-GCM, elliptic curves) | Real encryption of simulated traffic. |

Fallback: if the Rust spike (below) goes badly, the engine can be written in C++ via Emscripten with the same architecture. Go is not recommended because its WASM output is large and single-threaded.

## 7. Protocol build order

1. Ethernet frames, interfaces, cables with per-link latency, switch with MAC learning and flooding.
2. ARP with policy hooks.
3. IPv4, static routing, routers, ICMP (ping, TTL exceeded).
4. UDP, DHCP (full DORA, leases), DNS (resolver plus records).
5. TCP: handshake, data transfer, FIN/RST teardown, sequence and ACK numbers, retransmission timers, full state machine. Sliding window and congestion control follow.
6. Firewall (stateless and stateful, user selectable, ordered rules), NAT (source NAT, then port forwarding and static NAT).
7. Application services on default ports, user-changeable.
8. TLS with real cryptography, certificates, and key exchange.

## 8. Device palette (first release)

Workstation, switch, router, firewall. The canvas starts with two labeled boxes: DMZ and Internet. Both start empty. The user adds LANs (each with its own name and subnet mask) and decides whether they may communicate, using firewalls.

## 9. Data model sketch (YAML, illustrative)

```yaml
version: "0.1"
seed: 42
zones:
  - id: lan-a
    label: Office LAN
    cidr: 192.168.10.0/24
devices:
  - id: pc1
    type: workstation
    zone: lan-a
    interfaces:
      - name: eth0
        mac: "02:00:00:00:00:01"
        ip: 192.168.10.10/24
  - id: sw1
    type: switch
    interfaces: [{name: port1}, {name: port2}]
links:
  - [pc1.eth0, sw1.port1]
    # latencyMs is optional, default set by the engine
```

Every link has a latency field from day one. Bandwidth, loss, jitter, and MTU are reserved for later.

## 10. First-release UI

- Drag and drop devices, cable named interfaces, custom configuration menus (YAML is the internal format).
- Time controls: play, pause, step, speed up and slow down, and rewind.
- Raw event log (plain-language text optional).
- Per-device table viewers (ARP cache, MAC table, routing table).
- Undo/redo.
- Important: since packet animation and header inspection are deferred, table viewers and the event log are how users will see effects like ARP spoofing at launch.

## 11. Roadmap (solo-realistic)

- **Milestone 0, Zones UI (start here):** React + Vite canvas with the empty DMZ and Internet boxes. Add, rename, resize, and delete LAN zones, each with a name and subnet mask. Drag devices from the palette into zones, pan and zoom, undo/redo, and save/load the layout as YAML with IndexedDB autosave. UI only, no engine yet.
- **Milestone 1, Rust spike (about 2 weeks):** two hosts, one switch, virtual clock, event queue, one ARP request/reply, golden test. Decide Rust vs. C++ at the end.
- **Milestone 2, L2 MVP:** connect the engine to the canvas, cabling between named interfaces, MAC learning, ARP with policy options, event log, time controls.
- **Milestone 3, L3:** IPv4, routers, static routes, ICMP/ping, GitHub URL loading.
- **Milestone 4, L4 and services:** UDP, DHCP, DNS, then TCP.
- **Milestone 5, security devices:** firewalls, NAT.
- **Milestone 6, usability:** metrics, packet animation and inspector, terminal per host.
- **Later:** VLANs, STP, TLS and crypto, sliding window and congestion control, bandwidth/loss/jitter/MTU, dynamic routing, IPv6, PWA/offline, accessibility, schema versioning, user services.
