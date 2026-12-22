# Lead form (in chat)

When the bot can't finish a request, or the owner turns on "Ask for details", it asks for contact details inside the chat.

- A `surface` card in the message flow, at most 3 fields (name, phone, optional email). Phone first for Indian shops.
- Button says what happens: "Send my details". Under it, one line on who will see the details.
- After sending, the card turns into a bot message: "Thanks Karthik, the team will call you today."
- The lead lands in the owner's Leads table and inbox.
