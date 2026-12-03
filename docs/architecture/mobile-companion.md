# SIDON Mobile Companion

**Status:** Android-first product direction accepted for planning; implementation details remain open.

## Purpose

The SIDON mobile companion gives the owner secure access to the same SIDON organization while away from the desktop. It is a remote control and communication surface, not a second runtime that independently owns agents, workflows, venture data, or policy.

**Platform priority:** Android first, based on the owner's current device. Keep contracts and architecture portable so iOS can be considered later without holding up Android delivery.

## Core capabilities

### Conversational access
- Text conversations with SIDON, continuing conversations started on desktop.
- Push-to-talk and hands-free-in-app voice conversations.
- Streaming spoken responses with interruption and natural turn-taking.
- Contextual follow-ups such as “What happened with that task?” or “Ask the research team to compare the two options.”
- Voice and text share the same conversation, task, and authorization context.

### Notifications and alerts
- Task completed / failed / needs input.
- Approval requested, approved, denied, or expired.
- Important venture events, scheduled reports, incidents, and budget thresholds.
- Notification preferences by venture, severity, event type, and quiet hours.
- Deep links open the relevant task, approval, conversation, or venture.
- Notifications contain minimal sensitive information by default; detailed content requires authenticated app access.

### Remote command and approval
- Inspect agent activity, task status, run traces, reports, and artifacts.
- Pause, resume, or cancel eligible workflows.
- Approve or reject a specific action after reviewing its exact payload and consequences.
- Delegate bounded work by voice or text.
- No notification quick-action may bypass the policy engine or approval payload binding.

### Presence and continuity
- A conversation can move between desktop and mobile.
- The same durable workflow can be inspected and controlled from either device.
- Show runtime reachability and last-seen status clearly.
- Queue safe, non-urgent user messages while temporarily disconnected; clearly indicate that they are queued, not executed.
- Reconnect without duplicating commands or external side effects.

## Architecture

- **Mobile client:** Android-first application with a native-feeling experience. Choose the implementation framework after a small Android build, audio, notification, and background-execution spike. Keep the client API portable for a possible later iOS app.
- **Identity and device trust:** authenticated user sessions, device registration, revocation, secure token storage, and step-up authentication for sensitive approvals.
- **Remote access gateway:** authenticated encrypted connection to the SIDON runtime or an explicitly configured relay. Do not expose an unauthenticated local runtime port to the public internet.
- **Event delivery:** durable event/outbox service feeds Android push notification delivery and mobile sync.
- **Shared core:** mobile requests use the same domain services, task contracts, venture scopes, policy engine, approval service, and audit trail as desktop.
- **Voice transport:** ephemeral session credentials and an authenticated voice session broker; model/provider credentials remain server-side.
- **Hybrid mode:** local desktop runtime remains authoritative for local data. Remote reachability requires an explicit secure networking/relay configuration; it must not silently upload all local data to a cloud service.

## Security requirements

- Device-level session revocation and lost-device recovery.
- Short-lived access credentials and refresh-token rotation.
- Biometric/device unlock as a convenience, not a replacement for server-side authorization.
- Step-up authentication for high-risk actions.
- Approval binds to exact action payload, venture, run, actor, expiry, and policy version.
- Sensitive notification previews off by default or configurable.
- Remote commands are idempotent, traceable, rate-limited, and scoped.
- No arbitrary shell access or unrestricted agent tool access from mobile.
- Voice recognition is not identity verification; never approve consequential actions based only on a spoken voice match.

## Android-specific considerations

- Use Android push notifications for task events and approval requests; delivery is best-effort and must not be the only way to access critical information.
- Respect Android microphone permissions, foreground-service requirements, battery optimization, audio focus, and background execution limits.
- Start with push-to-talk and user-initiated in-app voice sessions. Do not promise an always-listening wake word until device/OS behavior, power use, and privacy controls are proven.
- Store session credentials using Android's secure credential facilities; support device logout and remote revocation.
- Test audio routing with speaker, wired headsets, and Bluetooth devices.

## Availability model

1. **Connected:** live conversations, task control, events, and approvals.
2. **Limited connection:** cached read-only information and queued safe messages; no false claim that a command has run.
3. **Offline:** local cached history and drafts only; actions requiring the runtime are unavailable until reconnection.

The desktop runtime must continue running scheduled and long-lived work when the desktop UI is closed, provided the host machine remains powered and the runtime service is enabled. Remote access is unavailable if the host is offline unless the user has explicitly configured a remote worker or hosted runtime.

## Delivery sequence

1. Shared conversation/task contracts and Android client technical spike.
2. Secure Android sign-in, device registration, venture/task read views.
3. Push notifications and deep links.
4. Approval inbox and safe workflow controls.
5. Push-to-talk voice conversation.
6. Streaming speech-to-speech, interruption, and cross-device continuity.
7. Optional wake-word / background activation research, subject to Android platform, privacy, battery, and OS restrictions.
8. Optional PSTN phone-call access through a telephony provider; separate from in-app voice and explicitly opt-in.
9. Evaluate iOS support after the Android experience and shared APIs are stable.

## Acceptance criteria

- A task started on desktop can be inspected and controlled on Android with the same durable run ID.
- A task started on Android is visible on desktop with the same durable run ID.
- Revoking a device prevents further access.
- An approval cannot be replayed against a changed action payload.
- Push notifications do not expose sensitive venture information by default.
- Offline/queued commands are visibly distinguished from executed commands.
- Voice and text use the same policy checks and audit records.
- The mobile app cannot bypass venture isolation or controlled-autonomy rules.
- Android voice sessions behave correctly across app foreground/background transitions allowed by the OS and clearly communicate when a session must remain in the foreground.
