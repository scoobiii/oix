# OIX Multi-Agent Roundtable and Live Broadcast

## Status

Design and protocol foundation only. This document does not claim that live agent debate, full-duplex voice, or YouTube broadcasting is implemented.

## Product behavior

OIX will provide one audience-facing room in which the existing OIX agents can hold a moderated roundtable. Each contribution is a first-class event with an agent identity, turn number, timestamp, text, and optional audio reference. The UI renders the conversation as a live transcript and can play each speaker's generated audio.

The first useful release is text-first and local-model compatible. Voice and public broadcast are separate capabilities and must be enabled independently.

## Reuse from current OIX

- Reuse `OixAgentConfig` and the five existing agent identities as presentation/persona metadata.
- Reuse Express and the existing HTTP server for authenticated room APIs.
- Reuse WebSocket infrastructure for room events and transcript updates.
- Reuse SQLite patterns for durable room, turn, transcript, and publication records.
- Reuse VUC hashing/signing facilities for audit records; do not treat a hash alone as proof that speech or a broadcast occurred.

The current agent configuration's `voiceName` is metadata, not a working TTS provider. Existing Gemini Harness proposal generation is not a multi-agent roundtable engine.

## Runtime architecture

1. **Room coordinator** creates a session, chooses eligible agents, applies turn policy, and enforces stop/cancel controls.
2. **Model adapter** calls one shared inference endpoint (initial target: local Qwen through an OpenAI-compatible llama.cpp server). Agents are role prompts over the shared model, not five independent model processes.
3. **Turn scheduler** serializes speech turns by default. A moderator may invite a rebuttal or hand off to a named agent. Parallel model calls remain opt-in and bounded by measured device capacity.
4. **Transcript/event bus** publishes turn-started, token/text-delta, turn-completed, interruption, and error events over WebSocket. Persist completed turns and recoverable session state.
5. **Speech pipeline** is pluggable ASR/TTS. TTS must support chunked output for low latency; barge-in cancels current playback/generation and records the interruption. Do not claim full-duplex until microphone capture, streaming ASR, streaming TTS, echo handling, and interruption are tested together.
6. **Broadcast adapter** publishes the composed program audio/video to YouTube Live. It must use an explicit owner-authorized YouTube OAuth connection, create/bind a broadcast and stream using the YouTube Live Streaming API, and keep stream keys server-side. The live transcript is also retained in OIX and can be exposed as captions/subtitles. Never place OAuth tokens or stream keys in the browser or repository.

## Moderation and safety

- The room owner starts, pauses, resumes, and ends a session.
- A moderator policy controls turn order, maximum turns, response length, and topic boundaries.
- Agents cannot invoke GitHub write actions, publish, or access external MCP tools merely because they can speak. Tool use is separately permissioned and requires approval for consequential actions.
- Public broadcast is OFF by default. Require a preflight preview and explicit confirmation before going live.
- Show a clear LIVE state only after YouTube confirms the broadcast is live; otherwise show draft, testing, or offline.
- Preserve a local transcript and audit trail, with configurable retention and deletion.

## Delivery sequence

### Phase 1 — text roundtable
- Room/session lifecycle and deterministic turn scheduler.
- Shared Qwen adapter with timeout, cancellation, bounded queue, and explicit model health.
- WebSocket transcript events and persistent transcript.
- Tests for turn ordering, cancellation, backpressure, malformed provider output, and session recovery.

### Phase 2 — voice
- Streaming ASR and TTS adapters, speaker identity, chunk timing, and synchronized transcript.
- Barge-in, echo/feedback mitigation, reconnect behavior, and mobile audio lifecycle.
- End-to-end tests on the target Android/Termux + Debian proot deployment.

### Phase 3 — YouTube Live
- OAuth connection and channel ownership checks.
- Broadcast/stream lifecycle, RTMP ingest, health monitoring, captions, reconnect and end-stream behavior.
- Private/unlisted rehearsal before public broadcast.
- Evidence from a real test broadcast; API mocks alone do not prove a live stream.

## Acceptance gates

Each phase has independent PASS/FAIL/UNVERIFIED status. No phase is PASS based solely on code presence. Attach test output, environment details, timestamps, hashes, and VUC signatures where applicable. YouTube Live remains UNVERIFIED until an authorized test broadcast is observed and its transcript/audio synchronization is checked.

## Initial resource policy

On the known Android-class memory budget, register all five agents but start with one shared Qwen inference worker and sequential turns. Measure tokens/s, first-token latency, RSS, queue wait, and thermal throttling before enabling more than one concurrent generation. Agent count is not inference concurrency.
