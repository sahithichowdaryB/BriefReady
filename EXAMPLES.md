# Examples to test BriefReady with

Copy a request into the **Paste the client's request** box and press **Analyse**. Each example says what it is meant to exercise and what you should see.

**How sure can the expectations be?** Two kinds of result:

- **Always the same (code, not the model):** vague words flagged, "Missing" items, the deadline-versus-content conflict rule, quotes being dropped when they are not word for word in the request, the daily limit, redaction.
- **Depends on the model:** which items are "Confirmed" or "Unclear", the wording of questions, and conflicts that need judgement. These are described as "expect something like". If the model reads it differently, that is not necessarily a bug, but a quote that is **not in the client's text** would be one.

---

## 1. The basic case: small club, Excel to online

Tests: Confirmed / Unclear / Missing, quotes traced to the client's words, questions for what is missing.

```text
Hi,

We're Riverside Rowing Club. We keep all our member details in an Excel spreadsheet that I update by hand, about 400 members including juniors.

We want to upgrade it to something online so it's easier to manage. We're a small club so it can't be too expensive.

Thanks,
Margaret
```

Expect something like:
- **Confirmed:** existing system (an Excel spreadsheet that I update by hand), number of records (about 400 members including juniors).
- **Unclear:** project type ("something online": website, app or portal?), budget ("it can't be too expensive": no amount).
- **Missing:** deadline, hosting and domain, who supplies content, maintenance, and so on. Each has a question you can send.
- Click an item: its quote is highlighted in the client's request.
- **Vague words flagged (always):** "not too expensive" (cost).

### Reply to try with example 1 (the Client's reply card)

```text
Thanks for the questions! It should be a members portal. The budget is about 3000 euros. Not sure about hosting yet, maybe your suggestion.

Best,
Margaret
```

Expect: proposals for **Project type** (Unclear → Confirmed, "a members portal") and **Budget range** (Unclear → Confirmed, "about 3000 euros"). Hosting stays open ("Not sure about hosting yet"). Nothing changes until you tick answers and press **Apply**. The reply's received date can be set to an earlier day.

Then look at **History** (under the brief): the analysis, and the reply with its date and quotes.

---

## 2. A deadline at risk (rule-based)

Tests: risk detection by rule. A date is set, but the content it depends on is undecided.

```text
Hello,

I run a small bakery and need a website for it. It has to be live by 14 March because we are launching a new menu that week.

I haven't decided yet what the pages should say, and I'm not sure who will write the text or take the photos.

Regards,
Tom
```

Expect: a **risk** (not a conflict) with both quotes: the deadline ("live by 14 March") and the undecided content. It comes with a question to the client. This one is rule-based, so it should appear whenever extraction finds the deadline and finds the content as unclear. Dismiss it with "Not a risk" and it disappears from the brief and from the PDF.

---

## 3. Two statements that contradict (model-judged conflict)

Tests: conflict between two quotes elsewhere in the request.

```text
Hi,

We want a members-only area for our cycling club, where members log in to update their own details and pay their fees.

To keep it simple, no one needs to log in. Everything should be open to anyone who visits the site.

Cheers,
Priya
```

Expect something like: a conflict between "members log in to update their own details" and "no one needs to log in". The model decides this one, so it may vary. Both quotes must be exact quotes from the text.

---

## 4. Vague wording everywhere

Tests: vague-term flagging (the list of words is in code, so this part is the same every time).

```text
Hi there,

We need a clean, modern website, simple to use and easy to update, with a contact form, a gallery, a blog etc. Ideally it would be cheap and fast. We need it ASAP, and it should look professional-looking and have all the features our competitors have.

Thanks
```

Expect these words underlined in the client's request, each with its kind and a question: **clean, modern, simple, easy to update** (listed as "easy to use"), **etc., Ideally, cheap, fast, ASAP, professional-looking, all the features**: 11 in all. I ran this text through the real word list to check. Dismiss one ("Fine as it is") and it leaves the request, the questions and the PDF. A vague word that is already covered by another question is marked "already asked about".

---

## 5. Redaction: private details never leave the browser

Tests: emails, phone numbers and links are removed before anything is sent or saved.

```text
Hi, I'm Dana from Greenfield Pottery. You can reach me at dana@greenfield-pottery.example or on +44 20 7946 0958.

Our current shop is at https://greenfield-pottery.example/shop and we want a better online store for about 60 products. Payments by card and PayPal.

Dana
```

Expect: the client's request shown in the brief has the email, phone number and link **removed**. The saved brief (it is saved automatically) holds the redacted text. The template should come out as **E-commerce store**.

---

## 6. A request with almost nothing in it

Tests: nothing is invented.

```text
Hi, I need a website. Can you help?
```

Expect: almost everything **Missing**, a very low settled count, and plenty of questions. Nothing should be "Confirmed" with a made-up quote.

---

## 7. A long, messy thread

Tests: a real-world paste (email thread, replies, signatures), and quote positions in long text.

```text
From: Jordan
Subject: Re: Re: website

Hi Sam, following up on our chat. We're a physio clinic with 3 locations (Leeds, York, Hull). Each needs its own page with opening hours and a map.

> On Tue, Sam wrote:
> Do you want online booking?

Yes, online booking is a must, patients should be able to pick a therapist and a time. We use a booking tool called Cliniko at the moment, I think it has some kind of plug-in, not sure.

We'd also like a blog for exercise tips, maybe once a month. Branding: we have a logo and our colours are teal and white. Photos of the team will come from the photographer, probably by end of April.

Launch before summer if we can.

Jordan
Clinic Manager
```

Expect something like: **Confirmed:** three locations, online booking with a choice of therapist and time, existing tool (Cliniko), a blog, logo and colours. **Unclear:** the plug-in ("not sure"), the deadline ("before summer if we can": no date), content supplier (photographer, "probably by end of April"). "maybe", "not sure" and "if we can" should be flagged as vague.

---

## 8. A request with only one project type (pick a template yourself)

Tests: the **Detect project type** dropdown and templates.

Paste example 1, then choose **General project** (or a template you created in **Templates**) in the project-type dropdown (it says "Detect project type") before analysing. The brief should say it was **checked against** the template you chose.

---

## 9. A message thread with a client reply: online shop (E-commerce store template)

Tests: a thread of several messages, the **E-commerce store** template (11 decisions), a rule-based risk, a judged conflict, redaction of an email and a phone number, then the Reconcile step with a reply that answers some decisions and leaves others open.

**Step 1.** Paste this thread and press **Analyse**:

```text
From: Hannah Doyle
Subject: Online shop for Wildflower Candles

--- Message 1, Monday ---

Hi Sam,

Thanks for chatting on Monday. We make hand-poured candles and sell them at craft markets and through Instagram messages. We have no online shop at the moment, so this would be a brand new one. We sell about 60 products, and each scent comes in three sizes.

--- Message 2, Wednesday ---

Following up on payments. Card payments are a must, and PayPal too, because lots of my customers ask for it. Delivery would be UK only to start with. I'm not sure whether to offer free postage over a certain amount, or just charge a flat rate.

We need it live before Mother's Day on 15 March, as that's our busiest week. I haven't decided yet who will take the product photos. My cousin might do them, but I'm not sure.

I'd like it to look clean and modern, and keep it simple, nothing fancy. Ideally it would also have a monthly candle subscription box, gift vouchers, and a loyalty points scheme. We're a tiny business so the budget is tight.

A friend told me to use Shopify, but I don't really know what that involves.

I will add the products myself, and my partner Jamie will pack and post the orders.

Hannah
Wildflower Candles
hannah@wildflowercandles.example
07700 900123
```

Expect something like:
- **Template:** E-commerce store.
- **Confirmed:** project type (a brand new online shop, "no online shop at the moment"), product catalogue ("about 60 products", three sizes), payments (card and PayPal), day-to-day running (Hannah adds products, Jamie packs orders).
- **Unclear:** shipping (UK only, but free postage or flat rate is undecided), who supplies content ("I haven't decided yet who will take the product photos"), shop platform ("a friend told me to use Shopify, but I don't really know what that involves"), budget ("the budget is tight", no amount).
- **Missing:** definition of done.
- **Conflicts and risks:** a risk from a deadline next to undecided content (this one comes from a rule, so it should appear whenever the deadline and the content are both found), and possibly a conflict between "keep it simple, nothing fancy" against the subscription box, vouchers and loyalty points (the model judges this one).
- **Vague words flagged (always):** *not sure, clean, modern, simple, ideally*.
- **Redaction:** the email address and phone number in the signature are removed from the request shown.

**Step 2.** The brief is already saved. Press **Record that I asked** beside **Copy email**, pick a date a few days ago and press **Record**. It is saved automatically.

**Step 3.** Open **Client's reply**, paste this into it, press **Find answers**, and tick what you want to apply:

```text
Hi Sam,

Thanks for the questions, here are my answers.

Budget: we can spend about £2,000 in total.

Photos: my cousin Lily will take them and send them to you by the end of February. The 15 March date is firm.

Shipping: UK only, a flat £3.95, and free over £40.

Shopify is fine, let's go with that.

For the launch I only need the shop, card and PayPal payments, and the delivery rates. The subscription box and the vouchers can wait until later. I'm not sure about the loyalty points yet.

I'd call it finished when a friend can place a real order and the money arrives in my account.

Best,
Hannah
```

Expect proposals like:
- **Budget range:** Unclear → Confirmed, "about £2,000".
- **Who supplies content:** Unclear → Confirmed, "my cousin Lily will take them".
- **Deadline:** confirmed or kept as it was, with "The 15 March date is firm".
- **Shipping and delivery:** Unclear → Confirmed ("UK only, a flat £3.95, and free over £40").
- **Shop platform:** Unclear → Confirmed ("Shopify is fine").
- **Definition of done:** Missing → Confirmed ("when a friend can place a real order and the money arrives in my account").
- **Core features:** at most partly settled: the subscription box and vouchers are "later", and the loyalty points are "not sure", so that decision should stay open (or be Unclear, not Confirmed).

Then check: the status chip goes from **Waiting for reply** to **Reply received**, the progress count goes up, and the History card shows the ask, the reply with its quotes, and the analysis in date order. Press **Remove reply** to see everything go back exactly.

---

## 10. Relative dates: "the day after tomorrow"

Tests: relative-date flagging, the suggested day, and a deadline that is only relative.

```text
From: Priya Nair
Sent: Tuesday 22 December 2026, 09:14
Subject: Website for our pop-up

Hi,

We're a pop-up bakery and we need a one-page website with our menu and opening hours. It has to be live the day after tomorrow, because we open on Thursday. We'd also like to see a first look by Friday.

Thanks,
Priya
```

Expect (the date rules are code, so these are always the same). Say today is Tuesday 22 December 2026:
- **Flagged as "A date to pin down":** "day after tomorrow" and "by Friday", underlined in the client's request. ("on Thursday" is not flagged: a day named with "on" is too often a day that has already passed.)
- **Message sent on** starts as today. The **Vague wording** card shows "day after tomorrow → Thursday 24 December 2026" and "by Friday → Friday 25 December 2026", says they were worked out from the day the message was sent, and asks the client nothing.
- **Deadline:** **Confirmed**, with a summary like "Live the day after tomorrow, which is Thursday 24 December 2026 (counted from the message date, Tuesday 22 December 2026)". It counts as settled, and "Which date is that?" is not in the questions to send.
- Change **Message sent on** to an earlier day: the Deadline's summary, the suggestions and the settled count all follow. Reload the page: the day you chose is still there.
- Replace the sentence with "live by 14 March, before Mother's Day": the date is a real one, so nothing about the Deadline is changed, and only "by Friday" is flagged.
- Try "Live next week would be great, and photos by next Friday": these can mean more than one day, so they stay open. The card asks "Which date is that?" and shows the possible days ("next Friday" gives both readings).

---

## Things to try on any example

| Try this | What you should see |
|---|---|
| Click an item, then its quote | The matching words are highlighted in the request. |
| **Edit** an item: change status or wording | "Edited by you" on it; the questions and the email update. |
| Confirm an item with no client quote | Marked "Added by you. The client's request does not say this." |
| Analyse a request, then refresh the page | The brief reopens from its address (`/brief/<id>`): it was saved automatically. Edits made after that are saved automatically too. |
| **Record that I asked** (beside **Copy email**), pick a past date and a few questions | An "Asked" entry on that date, and in each decision's own History. |
| Apply a reply, then **Remove reply** | Everything goes back exactly as before. |
| **Save as PDF**, with and without "Include the client's request" | The print dialog with only the brief. |
| **Templates**: add, edit, delete one | The built-in **General project** template cannot be deleted. |
| Analyse more than 30 times in a day | A message saying the daily limit has been reached. |
| Wait while an analysis runs | A full-page loading screen with a freelancer fun fact. |

## If something looks wrong

- A quote highlighted in the request that is **not** what the client wrote, or a "Confirmed" item with no quote the client actually wrote: that is a real bug, so please report it.
- Different items "Confirmed" or "Unclear" than described above: usually the model reading it differently. Run it again and compare.
- Before running the SQL files in `supabase/`, saving a reply or a recorded ask shows a message saying which file to run. That is expected.
