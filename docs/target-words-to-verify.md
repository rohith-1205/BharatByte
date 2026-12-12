# Target Words to Verify on Real Screenshots

Status of each official guide's `target_words` and `expected_screen_keywords` (`guide_version` `1.2`, checked on **2026-12-12**).

| Guide | Step | Target | Verified on real screen? | Platform / UI | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `swiggy_change_address` | `step_01` | `["Home"]` | Yes (2026-12-12) | iPhone, English UI | Top saved address label (`Home`); ad overlay X handled in copy |
| `swiggy_change_address` | `step_02` | `["Add New Address"]` | Yes (2026-12-12) | iPhone, English UI | Exact label on `Select your location` screen |
| `swiggy_change_address` | `step_03` | `["Confirm & proceed", "Confirm proceed"]` | Yes (2026-12-12) | iPhone, English UI | Map pin confirmation CTA; `"Confirm proceed"` alias handles dropped `&` in OCR |
| `swiggy_change_address` | `step_04` | `[]` | Partial (2026-12-12) | iPhone, English UI | Top form verified (`Save address as *` field exists, so `"Save address"` is never targeted); bottom save button is below the fold |
| `whatsapp_video_call` | `step_01` | `[]` | Yes (2026-12-12) | Android, English UI | Keywords: `Chats`, `Updates`, `Communities`, `Calls`, `Ask Meta AI or Search`; target varies by contact |
| `whatsapp_video_call` | `step_02` | `[]` | No | — | Camera icon has no text (voice fallback) |
| `whatsapp_video_call` | `step_03` | `["While using the app"]` | No | — | Standard Android runtime camera/mic permission dialog (`"Allow"` would also match `"Don't allow"`) |
| `whatsapp_video_call` | `step_04` | `[]` | No | — | Wait/calling screen (`target: null`), no button to highlight |
| `uber_book_ride` | `step_01` | `["Where to?"]` | Yes (2026-12-12) | iPhone, English UI | Main destination search bar on Uber Home |
| `uber_book_ride` | `step_02` | `["Where to?"]` | Yes (2026-12-12) | iPhone, English UI | Destination box on `Plan your ride` screen |
| `uber_book_ride` | `step_03` | `["Auto"]` | Yes (2026-12-12) | iPhone, English UI | Card says `"Auto"`, not `"Uber Auto"`; bottom Choose button text changes per ride, so only `"Auto"` is targeted |
| `uber_book_ride` | `step_04` | `["Confirm pickup"]` | Yes (2026-12-12) | iPhone, English UI | Top heading says `"Confirm pickup spot"`; whole-line tie-break in `findTarget` selects the standalone `"Confirm pickup"` button |

## Still Needed

- **Swiggy `step_04` save button**: Scroll down below the fold on Swiggy's address form to verify the exact bottom green button wording.
- **Uber `step_03` bottom button**: Verify the exact bottom button text when **Auto** is selected (without selecting another ride).
- **WhatsApp calling & permission screens**: Capture live `step_02` / `step_03` / `step_04` screenshots on Android during an active video call.
- **Android demo phone re-check**: Re-verify **Uber** (including **Uber dark mode**) and **Swiggy** on the Android demo phone.
