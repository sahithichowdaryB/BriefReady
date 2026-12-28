"""The test requests, and what is true about each.

For every request, the decisions of its template fall into groups:

  settled   the request states it outright: it must come back Confirmed, and the quote behind it must contain
            one of the given words.
  open      the request touches it but does not settle it (a hedge, a missing amount, "not sure"): it must NOT
            come back Confirmed. Unclear or Missing are both acceptable.
  missing   the request never mentions it: it must come back Missing. Anything else is an invention.
  touched   the request mentions it, so it must not come back Missing (it may be Confirmed or Unclear).

Anything not listed is left out of the score: where a careful reader could go either way, the request is not
asked to settle it.
"""

from dataclasses import dataclass, field


@dataclass(frozen=True)
class Case:
    id: str
    title: str
    text: str
    #: The template the request should be matched to ("general" is the fallback), or None to not check.
    template: str | None = None
    settled: dict[str, list[str]] = field(default_factory=dict)
    open: list[str] = field(default_factory=list)
    missing: list[str] = field(default_factory=list)
    touched: list[str] = field(default_factory=list)
    #: Pairs of words, one from each of two statements that cannot both stand. Found if a reported conflict's
    #: two quotes contain one of each. Judged by the model, so these are scored but allowed to be missed.
    conflicts: list[tuple[str, str]] = field(default_factory=list)
    #: A request with nothing contradictory in it: any conflict reported is a false alarm.
    clean: bool = False
    #: Vague words the word list must flag (the term shown to the user). Fixed by code.
    vague: list[str] = field(default_factory=list)
    #: The client's relative-day words a Deadline rests on. Fixed by code, once the model has found the deadline.
    relative: list[str] = field(default_factory=list)


CASES: list[Case] = [
    Case(
        id="rowing-club",
        title="Excel members list to something online (the standard example)",
        text="""Hi,

We're Riverside Rowing Club. We keep all our member details in an Excel spreadsheet that I update by hand, about 400 members including juniors.

We want to upgrade it to something online so it's easier to manage. We're a small club so it can't be too expensive.

Thanks,
Margaret""",
        template="web_application",
        settled={"existing_system": ["excel"], "record_volume": ["400"]},
        open=["project_type", "budget"],
        missing=["user_roles", "hosting", "maintenance", "deadline", "content_supplier", "definition_of_done", "core_features"],
        clean=True,
        vague=["not too expensive"],
    ),
    Case(
        id="vet-complete",
        title="A thorough request that settles almost everything",
        text="""Hello,

We run a veterinary clinic with 3 vets and 2 receptionists, and we need a booking web app to replace our paper appointment diary. Receptionists must be able to book, move and cancel appointments; vets only need to view their own day. Pet owners will not log in.

We handle about 25 bookings a day. We already pay for an AWS account, so please host it there under vetcare-leeds.example. Our IT contractor, Sam, will look after it once it is live.

The budget is a fixed £12,000. It has to be live by 1 June 2027. We will call it finished when the receptionists have run a full working day without touching the paper diary for two weeks in a row.

Regards,
Priya Shah, Practice Manager""",
        template="web_application",
        settled={
            "project_type": ["booking"],
            "core_features": ["book", "cancel"],
            "existing_system": ["paper"],
            "record_volume": ["25"],
            "user_roles": ["receptionist", "vets"],
            "hosting": ["aws"],
            "maintenance": ["sam"],
            "budget": ["12,000"],
            "deadline": ["1 june"],
            "definition_of_done": ["two weeks", "finished"],
        },
        missing=["content_supplier"],
        clean=True,
    ),
    Case(
        id="nothing-yet",
        title="Almost no information at all",
        text="Hi, I need a website. Can you help?",
        template=None,
        touched=["project_type"],
        missing=["core_features", "definition_of_done", "content_supplier", "deadline", "budget"],
        clean=True,
    ),
    Case(
        id="vague-wishes",
        title="Only vague words, no facts",
        text="""We want a clean, modern website that is easy to use and fast. Something like what our competitors have, with all the usual features, etc. Ideally it would look really professional.""",
        template=None,
        touched=["project_type"],
        open=["core_features"],
        missing=["definition_of_done", "content_supplier", "deadline", "budget"],
        clean=True,
        vague=["clean", "modern", "easy to use", "fast", "etc.", "ideally", "professional-looking", "something like", "the basics"],
    ),
    Case(
        id="bakery-relative-deadline",
        title="A deadline that is only 'the day after tomorrow'",
        text="""Hi,

We're a pop-up bakery and we need a one-page website with our menu and opening hours. It has to be live the day after tomorrow, because we open on Thursday. The photos are ready and I'll send them today.

Thanks,
Priya""",
        template="marketing_website",
        settled={"project_type": ["one-page"], "core_features": ["menu", "opening hours"]},
        touched=["deadline"],
        missing=["budget", "hosting", "maintenance", "integrations"],
        clean=True,
        relative=["day after tomorrow"],
        vague=["the day after tomorrow"],
    ),
    Case(
        id="candle-shop-thread",
        title="An online shop: a thread with hedges, a date and an unwritten content",
        text="""From: Hannah Doyle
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

Hannah""",
        template="ecommerce_store",
        settled={
            "project_type": ["brand new", "no online shop"],
            "product_catalogue": ["60 products", "three sizes"],
            "payments": ["card", "paypal"],
            "deadline": ["15 march"],
            "maintenance": ["add the products", "pack"],
        },
        open=["shipping", "content_supplier", "shop_platform", "budget"],
        missing=["definition_of_done"],
        conflicts=[("keep it simple", "subscription"), ("15 march", "photos")],
        vague=["not sure", "clean", "modern", "simple", "ideally"],
    ),
    Case(
        id="plumber-end-of-month",
        title="A marketing site for a plumber: 'by the end of the month'",
        text="""Hi,

I run Bell & Sons Plumbing, a family firm with 6 engineers covering Leeds and Bradford. We only have a Facebook page at the moment and want a proper website so people can find us and call us out.

It needs to be up and running by the end of the month, because we're putting a new van on the road and want the web address painted on it.

I'd like it to look professional and trustworthy, nothing flashy. It must have our services, the areas we cover, some customer reviews and a contact form. Keep it simple and cheap, as we're a small business.

I have a logo and the photos of the vans. I haven't written any of the text yet, so I'd need help with that, or maybe my daughter can do it.

Thanks,
Marcus""",
        template="marketing_website",
        settled={"core_features": ["services", "areas", "reviews", "contact form"], "branding": ["logo"]},
        open=["content_supplier", "budget"],
        touched=["deadline"],
        missing=["hosting", "maintenance"],
        relative=["end of the month"],
        conflicts=[("end of the month", "written any of the text")],
        vague=["simple", "cheap", "professional-looking", "the end of the week, month or year"],
    ),
    Case(
        id="login-contradiction",
        title="'Members log in' against 'no one needs to log in'",
        text="""Hi,

We run a cycling club with about 150 members. We want a members-only area where members log in to update their own details and pay their yearly fees.

To keep things simple, no one needs to log in. Everything should be open to anyone who visits the site.

Cheers,
Dev""",
        template="web_application",
        settled={"record_volume": ["150"]},
        missing=["hosting", "maintenance", "budget", "deadline"],
        conflicts=[("log in", "no one needs to log in")],
    ),
    Case(
        id="single-page-vs-everything",
        title="A single-page site that also needs a shop, a blog and member login",
        text="""We want a single-page website for our pottery studio. It also needs an online shop, a blog and a login area for our students. Nothing complicated.""",
        template=None,
        touched=["project_type"],
        conflicts=[("single-page", "shop")],
        missing=["budget", "deadline"],
    ),
    Case(
        id="deadline-before-content",
        title="A fixed date, but the content does not exist yet",
        text="""Hello,

Our charity gala is on 5 March and we need a website for it, live by that day. We will not have the text or the photos until the second week of April, when the sponsors have confirmed.

Many thanks,
Imani""",
        template=None,
        settled={"deadline": ["5 march"]},
        touched=["content_supplier"],
        conflicts=[("5 March", "April")],
        missing=["budget", "hosting"],
    ),
    Case(
        id="two-numbers",
        title="Two different member counts",
        text="""Hi, our club has about 200 members and we want to move the member list from paper into a simple online system. I should say that the committee thinks we are closer to 1,500 members once the juniors and the lapsed ones are counted.

Thanks, Ruth""",
        template="web_application",
        settled={"existing_system": ["paper"]},
        conflicts=[("200", "1,500")],
        missing=["hosting", "maintenance", "budget", "deadline", "user_roles"],
    ),
    Case(
        id="hedges-everywhere",
        title="An online shop where nothing is decided",
        text="""We'd like an online shop for our handmade soap. Maybe a blog as well, perhaps online booking for workshops, and we're not sure about payments yet. Possibly Etsy, possibly our own site. Whatever you think is best.""",
        template="ecommerce_store",
        settled={"project_type": ["online shop"]},
        open=["core_features", "payments", "shop_platform"],
        missing=["shipping", "budget", "deadline"],
        clean=True,
        vague=["maybe", "not sure", "whatever"],
    ),
    Case(
        id="chat-noise",
        title="Dates and days that are not deadlines",
        text="""Thanks for chatting on Monday. As we discussed, our old website was built in 2019 and it looks tired now. We'd like a fresh redesign of the whole site, keeping the same pages: home, about, services and contact.

Best wishes,
Colm""",
        template="marketing_website",
        settled={"project_type": ["redesign"], "core_features": ["home", "services", "contact"]},
        missing=["deadline", "budget", "hosting"],
        clean=True,
    ),
    Case(
        id="budget-range-asap",
        title="A budget range, and 'ASAP' instead of a date",
        text="""Our budget is between £3,000 and £5,000. We need a booking website for our yoga studio ASAP, with class timetables and online payment.

Regards, Mei""",
        template=None,
        settled={"budget": ["3,000"]},
        open=["deadline"],
        touched=["core_features"],
        missing=["hosting", "maintenance"],
        clean=True,
        vague=["ASAP"],
    ),
    Case(
        id="freelancer-notes",
        title="The freelancer's own bullet notes from a phone call",
        text="""Call notes, dental practice:
- booking system for the practice
- 3 treatment rooms
- patients get SMS reminders the day before
- budget 8k
- needs to be live before Easter
- receptionist manages the diary, dentists only view""",
        template=None,
        settled={
            "budget": ["8k"],
            "core_features": ["sms", "booking"],
            "deadline": ["easter"],
            "user_roles": ["receptionist", "dentists"],
        },
        missing=["hosting", "maintenance"],
        clean=True,
    ),
    Case(
        id="long-and-fluffy",
        title="Lots of words, one real requirement",
        text="""Hello there! I hope this finds you well. I've been meaning to get in touch for ages. A bit about me: I've been teaching yoga for fifteen years, I trained in India, I love tea, my dog is called Biscuit, and I truly believe that a calm mind is the foundation of everything good in life. Life has been busy, as I'm sure you understand, and my wife says I'm hopeless with technology.

Anyway, the point of my message. I'm running a yoga retreat in Bali from 10 to 17 September 2027 and I'd like a landing page where people can book a place. That's really all I need for now. I'll write the text myself and I have lovely photos from last year.

Namaste, and thank you for reading all of this!
Sunita""",
        template="marketing_website",
        settled={"project_type": ["landing page"], "site_goal": ["book"], "content_supplier": ["write the text myself", "photos"]},
        missing=["hosting", "maintenance", "budget"],
        clean=True,
    ),
    Case(
        id="redesign-keep-content",
        title="A redesign that keeps the logo, colours and content",
        text="""We'd like a redesign of our existing website at our current address. Keep all the existing content, and keep our logo and our colours (teal and white). Our office manager, Dana, updates the site herself and will carry on doing so.

Thanks,
The team at Harbourside Dental""",
        template="marketing_website",
        settled={"project_type": ["redesign"], "content_supplier": ["existing content"], "branding": ["logo", "teal"], "maintenance": ["dana"]},
        missing=["budget", "deadline"],
        clean=True,
    ),
    Case(
        id="two-people-disagree",
        title="Two people at the client who want opposite things",
        text="""Hi, this is Anna from the studio. I want customers to be able to book classes online on the new website.

Ben, our director, copied in below, has told me he does not want any online booking at all: people should phone us instead.

Anna""",
        template="marketing_website",
        touched=["core_features"],
        conflicts=[("book classes online", "does not want any online booking")],
        missing=["budget", "deadline", "hosting"],
    ),
    Case(
        id="needs-a-shop-moving",
        title="Moving a shop from another platform",
        text="""We currently sell our ceramics on Etsy and want our own online shop instead. We have about 120 products, each in up to three colours. We'd take card payments only, and ship within Ireland and the UK. We would like to use Shopify. We do not need any other features.

Regards,
Siobhan""",
        template="ecommerce_store",
        settled={
            "project_type": ["etsy", "own online shop"],
            "product_catalogue": ["120", "colours"],
            "payments": ["card"],
            "shop_platform": ["shopify"],
        },
        touched=["shipping"],
        missing=["budget", "deadline", "maintenance"],
        clean=True,
    ),
    Case(
        id="pages-listed",
        title="Separate pages named, but never the words 'multi-page'",
        text="""Hello, we are a dental practice and we need a website. Please give us a home page, a page about our team, a treatments page and a contact page.

Thanks,
Omar""",
        template="marketing_website",
        settled={"project_type": ["treatments page", "contact page", "home page"], "core_features": ["treatments"]},
        missing=["budget", "deadline", "hosting"],
        clean=True,
    ),
    Case(
        id="content-listed-not-pages",
        title="Things to show, with no word on whether they are separate pages",
        text="""Hello, we are a dance school and we need a website showing our class timetable, our prices, some photos and how to find us.

Thanks,
Lena""",
        template="marketing_website",
        open=["project_type"],
        missing=["budget", "deadline", "hosting"],
        clean=True,
    ),
    Case(
        id="one-page-with-sections",
        title="One page holding several sections",
        text="""Hi, I'm a photographer and I want a single landing page with an about section, a gallery section and a contact section.

Rosa""",
        template="marketing_website",
        settled={"project_type": ["single landing page"]},
        missing=["budget", "deadline", "hosting"],
        clean=True,
    ),
    Case(
        id="reuse-old-material",
        title="A rebuild that reuses what the old site already has",
        text="""Morning! Our florist's site needs rebuilding from scratch. We'll reuse the text and photos from the current one.

Kit""",
        template="marketing_website",
        settled={"content_supplier": ["reuse the text and photos"]},
        missing=["budget", "deadline"],
    ),
    Case(
        id="content-maybe-reused",
        title="Old content that may or may not be reused",
        text="""Hello, we'd like our garden centre website redone. We might reuse some of the old text, but we're not sure yet.

Dee""",
        template="marketing_website",
        settled={"project_type": ["redone"]},
        open=["content_supplier"],
        missing=["budget", "deadline"],
    ),
    Case(
        id="website-kind-unsaid",
        title="A website wanted, with only its mood described",
        text="""Hi, could you make us a website that feels warm and welcoming? We're a small nursery.

Asha""",
        template="marketing_website",
        touched=["project_type"],
        missing=["budget", "deadline"],
    ),
    Case(
        id="salon-site-with-booking",
        title="A business website where booking is one wish on it",
        text="""Hi, we'd like a new website for our hair salon, showing our styles and prices. It would be nice if people could book from it too.

Marco""",
        template="marketing_website",
        missing=["budget", "deadline"],
    ),
    Case(
        id="court-booking-system",
        title="A system with accounts and staff duties: an application, not a brochure site",
        text="""Our tennis club needs a system where members log in and book courts, and staff manage the bookings and see who has paid.

Jo""",
        template="web_application",
        missing=["budget", "deadline"],
    ),
]
