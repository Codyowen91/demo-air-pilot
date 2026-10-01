# Fix the simulator mobile composer

## Changes
- Adjust only the AI Receptionist Simulator’s phone layout so the composer sits fully above the fixed bottom navigation.
- Keep the message field and Send button full-width, visible, and comfortably tappable without affecting desktop.
- Account for the phone safe area and reduced viewport height when the on-screen keyboard opens.

## Verification
- Manually check the simulator at phone width, including focused input/keyboard-sized viewport and horizontal overflow.
- Run the complete rules-engine (118), AI simulator (26), and staff-review (34) suites.
- Confirm the latest application build is healthy.
