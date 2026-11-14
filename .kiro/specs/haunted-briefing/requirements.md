# Requirements: Haunted morning séance

## Glossary
- **Crew**: the ghost agents (Chief, Scout, Builder, Keeper).
- **Briefing**: the morning message the crew sends to the founder in Telegram.
- **Memory**: a one-line fact stored by the Keeper, with an ID.
- **Feedback**: a 👎 on a briefing line with a reason typed in the next message.

## Requirements

1. WHEN the scheduled time arrives, THE system SHALL send one briefing to the founder's Telegram chat.
2. WHEN a briefing line is written, THE system SHALL attach at least one memory ID that the line rests on.
3. IF a line has no supporting memory, THEN THE system SHALL drop that line before sending.
4. WHEN the founder replies 👎 with a reason, THE system SHALL store the reason as a memory.
5. WHEN the next briefing is written, THE system SHALL recall recent feedback memories before writing.
6. WHEN the founder sends a decision, next step or done note, THE system SHALL store it as a memory and confirm in Telegram.
7. THE web office SHALL show each crew member, the briefing lines, and the memory ID behind each line.
8. THE web office SHALL NOT accept input except the open-office link.
9. THE system SHALL NOT store ephemeral UI state (positions, animations) as memory.
10. WHERE Walrus Memory is unreachable, THE system SHALL say so in Telegram and SHALL NOT invent a briefing.
