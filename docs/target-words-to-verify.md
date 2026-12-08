# Target Words to Verify on Real Screenshots

These `target_words` entries were chosen from each step's English instruction and `expected_screen_keywords`. Verify each row against real English Android screenshots of Swiggy, WhatsApp, and Uber.

| guide | step_id | target_words | Notes | Verified on real screenshot? |
| :--- | :--- | :--- | :--- | :--- |
| `swiggy_change_address` | `step_01` | `["Delivering to", "Home"]` | Top location header label varies by saved address name | |
| `swiggy_change_address` | `step_02` | `["Add address"]` | Check exact casing/wording (`Add address` vs `Add new address`) | |
| `swiggy_change_address` | `step_03` | `["House"]` | First address input placeholder (`House / Flat / Block No.`) | |
| `swiggy_change_address` | `step_04` | `["Save address"]` | Bottom CTA button (`Save address` vs `Save & proceed`) | |
| `whatsapp_video_call` | `step_01` | `["Amma"]` | Example contact name; real screens vary per contact | |
| `whatsapp_video_call` | `step_02` | `["Video call", "Video"]` | Top-right video icon may have no OCR text on real Android UI | |
| `whatsapp_video_call` | `step_03` | `["Allow"]` | Android 11+ dialog may show `While using the app` | |
| `whatsapp_video_call` | `step_04` | `[]` | Wait screen (`target: null`), no button to highlight | |
| `uber_book_ride` | `step_01` | `["Where to?"]` | Main destination bar on Uber Home | |
| `uber_book_ride` | `step_02` | `["Destination"]` | Search input / list rows vary with typed place name | |
| `uber_book_ride` | `step_03` | `["Uber Auto"]` | Ride option row in list | |
| `uber_book_ride` | `step_04` | `["Confirm"]` | Bottom booking button (`Confirm` vs `Choose Uber Auto`) | |
