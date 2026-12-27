# Parts from everyone

`/everyone` is the place where anybody can add a part, without an account and without anybody looking at it first (decided by the founder on 27 December 2026). It is kept apart from the library: the fitting room does not wear these parts and the AI connector does not hand them out.

| Address | What |
| --- | --- |
| `/everyone` | The list. The name you point at runs beside it. |
| `/everyone/<id>` | One part, large. |
| `/everyone/add` | One sentence to fill in, the code, the part running beside it. |
| `/everyone/owner` | The owner's desk: what was reported, hide, bring back. |

## How it is built

`public/everyone/` is one page of its own without a framework. It talks straight to the store, a Supabase project named `matter-parts`; `store/everyone.sql` is all of it. The tables are closed. Eight functions are the only doors, and every limit and check sits in them, so nobody gets around them by leaving out the page. The key in `everyone.js` is made to be public and opens those eight doors only.

- **Limits:** 120 KB a part, 5 parts and 20 reports a day for one person, 300 parts a day and 3,000 in all for everybody. A person is a network address, kept only in a scrambled form.
- **Checked when it is added:** nothing from other addresses, no frames, no network, no storage, no questions for passwords or cards, nothing twice.
- **Reports:** three different people take a part out of sight until the owner has looked. A part the owner brought back needs three new ones.

## The sealed room

A stranger's code runs only in `frame.html`, in a frame with `sandbox="allow-scripts"` and with rules of its own (`ROOM` in `next.config.ts`). There it cannot reach the page, cookies, storage, the network, a new window or another address. A part that stops answering for six seconds is closed. Never put any of its HTML into the page itself: everything a stranger wrote is set as text.

## For the owner

- **The password** can be set only while a window for it is open. In the SQL editor of the store: `update inside.secret set claim_until = now() + interval '30 minutes';` Then type a new password at `/everyone/owner` and press "Set the password". The same way changes it later.
- **A quiet week:** the free store goes to sleep after about seven days without visitors. The page then says that the store cannot be reached; wake it with "Restore" in Supabase.
- **Into the library:** take the code, make a part of it by `docs/PART-CONTRACT.md`, and name the maker.
