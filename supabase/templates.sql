-- BriefReady: templates stored in the database.
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Safe to run again: it never overwrites or restores templates a user has changed or deleted.
--
-- If you ran an earlier version of this file, run this first (it only held test data):
--     drop table if exists public.templates cascade;
--
-- How it works
--   * starter_templates is the shared starter set. Nobody can change it through the app.
--   * templates holds each user's own copy. The first time someone signs in, the app calls
--     ensure_my_templates(), which copies the starter set to them. After that they can add,
--     edit and delete their own templates freely; nobody else can see or touch them.
--   * The one rule: the "general" template can never be deleted (and its id can never change),
--     because it is the fallback used when no other template fits a request.

-- 1. The shared starter set --------------------------------------------------------------------

create table if not exists public.starter_templates (
  slug        text primary key check (slug ~ '^[a-z0-9_]{1,80}$'),
  name        text not null check (char_length(name) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  -- [{id, label, description, default_priority, question}, ...] in the order they are asked.
  fields      jsonb not null check (jsonb_typeof(fields) = 'array' and jsonb_array_length(fields) between 1 and 30),
  position    integer not null default 0
);

alter table public.starter_templates enable row level security;

drop policy if exists "starter templates: read" on public.starter_templates;
create policy "starter templates: read" on public.starter_templates
  for select to authenticated
  using (true);
-- No insert, update or delete policy: the starter set can only be changed from this SQL editor.

-- 2. Each user's own templates -----------------------------------------------------------------

create table if not exists public.templates (
  id          uuid primary key default gen_random_uuid(),
  -- Filled in by the database from the signed-in user, never trusted from the browser.
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The id the analysis and saved briefs use: web_application, general, ... for the starter
  -- set, custom_<random> for templates a user writes themselves.
  slug        text not null check (slug ~ '^[a-z0-9_]{1,80}$'),
  name        text not null check (char_length(name) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  fields      jsonb not null check (jsonb_typeof(fields) = 'array' and jsonb_array_length(fields) between 1 and 30),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, slug)
);

alter table public.templates enable row level security;

drop policy if exists "templates: read own" on public.templates;
create policy "templates: read own" on public.templates
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "templates: add own" on public.templates;
create policy "templates: add own" on public.templates
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "templates: change own" on public.templates;
create policy "templates: change own" on public.templates
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- The one protected template: general can be edited, but never deleted.
drop policy if exists "templates: delete own except general" on public.templates;
create policy "templates: delete own except general" on public.templates
  for delete to authenticated
  using (user_id = (select auth.uid()) and slug <> 'general');

-- A template's id (and owner) can never change. Without this, general could be renamed to
-- something else and then deleted. Also keeps updated_at honest.
create or replace function public.templates_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.slug <> old.slug then
    raise exception 'A template''s id cannot be changed';
  end if;
  if new.user_id <> old.user_id then
    raise exception 'A template''s owner cannot be changed';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists templates_guard on public.templates;
create trigger templates_guard
  before update on public.templates
  for each row execute function public.templates_guard();

-- 3. Giving each user their copy of the starter set --------------------------------------------

-- Remembers who has already been given their copy, so a template someone deleted stays deleted.
create table if not exists public.template_setup (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.template_setup enable row level security;
-- No policies on purpose: only the functions below, which run with elevated rights, touch it.

-- Called by the app on every load. Copies the starter set the first time, does nothing after.
create or replace function public.ensure_my_templates()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    return;
  end if;

  insert into public.template_setup (user_id) values (me) on conflict (user_id) do nothing;
  if not found then
    return; -- already set up: whatever the user deleted since then stays deleted
  end if;

  insert into public.templates (user_id, slug, name, description, fields)
  select me, s.slug, s.name, s.description, s.fields
  from public.starter_templates s
  on conflict (user_id, slug) do nothing;
end;
$$;

revoke execute on function public.ensure_my_templates() from public, anon;
grant execute on function public.ensure_my_templates() to authenticated;

-- 4. The starter set itself --------------------------------------------------------------------
-- Running this file again refreshes these rows; users' own copies are never touched.

-- BEGIN SEED (generated by `python -m app.templates.seed` in backend/; do not edit by hand)
insert into public.starter_templates (slug, name, description, fields, position)
values ('ecommerce_store', 'E-commerce store', 'An online shop that sells products or services with checkout and payment, including moving an existing shop to a new platform.',
$fields$[
  {
    "id": "project_type",
    "label": "Project type",
    "description": "What kind of shop is wanted: a new store, an upgrade, or a move from another platform or marketplace.",
    "default_priority": "critical",
    "question": "Is this a brand-new shop, or are you moving or upgrading one you already have?"
  },
  {
    "id": "core_features",
    "label": "Core features",
    "description": "What the shop must offer beyond browsing and buying: accounts, discounts, reviews, subscriptions, bookings.",
    "default_priority": "important",
    "question": "Apart from browsing and buying, what should customers be able to do in the shop?"
  },
  {
    "id": "definition_of_done",
    "label": "Definition of done",
    "description": "How client and builder will agree that the work is finished.",
    "default_priority": "important",
    "question": "How will we know the project is finished? What has to be working on handover day?"
  },
  {
    "id": "content_supplier",
    "label": "Who supplies content",
    "description": "Who provides text, images and data, and by when.",
    "default_priority": "critical",
    "question": "Who on your side will supply the content and data, and by when?"
  },
  {
    "id": "deadline",
    "label": "Deadline",
    "description": "A date, event or deadline the work must be ready for.",
    "default_priority": "important",
    "question": "Is there a date or event this needs to be ready for?"
  },
  {
    "id": "budget",
    "label": "Budget range",
    "description": "The amount the client expects or is able to spend.",
    "default_priority": "important",
    "question": "Do you have a budget range in mind for this?"
  },
  {
    "id": "product_catalogue",
    "label": "Product catalogue",
    "description": "What is sold, how many products there are, and whether they come in variants such as size or colour.",
    "default_priority": "critical",
    "question": "What will you sell, roughly how many products are there, and do they come in sizes, colours or other variants?"
  },
  {
    "id": "payments",
    "label": "Payments",
    "description": "Which payment methods and providers the shop must accept.",
    "default_priority": "critical",
    "question": "How should customers pay (card, PayPal, bank transfer, others), and do you already have a payment provider?"
  },
  {
    "id": "shipping",
    "label": "Shipping and delivery",
    "description": "Where orders are delivered and how shipping costs are worked out, or whether goods are digital or collected.",
    "default_priority": "important",
    "question": "Where will you deliver to, and how should shipping be charged?"
  },
  {
    "id": "shop_platform",
    "label": "Shop platform",
    "description": "Which platform the shop runs on (Shopify, WooCommerce, custom) and whether one is already in use.",
    "default_priority": "important",
    "question": "Do you have a preferred shop platform such as Shopify or WooCommerce, or are you already using one?"
  },
  {
    "id": "maintenance",
    "label": "Day-to-day running",
    "description": "Who adds products, handles orders and updates the shop after launch.",
    "default_priority": "optional",
    "question": "After launch, who will add products, process orders and keep the shop up to date?"
  }
]$fields$::jsonb, 0)
on conflict (slug) do update set
  name = excluded.name, description = excluded.description,
  fields = excluded.fields, position = excluded.position;

insert into public.starter_templates (slug, name, description, fields, position)
values ('marketing_website', 'Marketing website', 'A website that presents a business, person, event or offer: landing pages, portfolio, company or brochure sites, and redesigns of them. No online shop or data system.',
$fields$[
  {
    "id": "project_type",
    "label": "Project type",
    "description": "What kind of site is wanted: a single landing page, a multi-page site, or a redesign of an existing one.",
    "default_priority": "critical",
    "question": "Is this a single landing page, a site with several pages, or a redesign of a site you already have?"
  },
  {
    "id": "core_features",
    "label": "Pages and sections",
    "description": "Which pages or sections the site needs (home, about, services, contact, gallery, blog).",
    "default_priority": "critical",
    "question": "Which pages or sections should the site have?"
  },
  {
    "id": "definition_of_done",
    "label": "Definition of done",
    "description": "How client and builder will agree that the work is finished.",
    "default_priority": "important",
    "question": "How will we know the project is finished? What has to be working on handover day?"
  },
  {
    "id": "content_supplier",
    "label": "Who supplies content",
    "description": "Who provides text, images and data, and by when.",
    "default_priority": "critical",
    "question": "Who on your side will supply the content and data, and by when?"
  },
  {
    "id": "deadline",
    "label": "Deadline",
    "description": "A date, event or deadline the work must be ready for.",
    "default_priority": "important",
    "question": "Is there a date or event this needs to be ready for?"
  },
  {
    "id": "budget",
    "label": "Budget range",
    "description": "The amount the client expects or is able to spend.",
    "default_priority": "important",
    "question": "Do you have a budget range in mind for this?"
  },
  {
    "id": "site_goal",
    "label": "Main visitor action",
    "description": "The one thing visitors should do: call, book, sign up, request a quote, buy elsewhere.",
    "default_priority": "important",
    "question": "What is the main thing you want visitors to do on the site, such as call you, book or sign up?"
  },
  {
    "id": "branding",
    "label": "Branding and style",
    "description": "Whether a logo, colours and fonts exist, and the look the client wants.",
    "default_priority": "important",
    "question": "Do you already have a logo, colours and fonts, and is there a site whose style you like?"
  },
  {
    "id": "integrations",
    "label": "Forms and integrations",
    "description": "Contact or booking forms, newsletter sign-up, analytics, social media or other services the site connects to.",
    "default_priority": "optional",
    "question": "Should the site connect to anything, such as a contact form, newsletter, booking tool or analytics?"
  },
  {
    "id": "hosting",
    "label": "Hosting and domain",
    "description": "Where the site will run and which domain it uses.",
    "default_priority": "optional",
    "question": "Do you already have a domain name or hosting, or should we arrange them?"
  },
  {
    "id": "maintenance",
    "label": "Updates after launch",
    "description": "Who changes text and images on the site after launch, and how.",
    "default_priority": "optional",
    "question": "After launch, will you update the content yourself, or should we look after it?"
  }
]$fields$::jsonb, 1)
on conflict (slug) do update set
  name = excluded.name, description = excluded.description,
  fields = excluded.fields, position = excluded.position;

insert into public.starter_templates (slug, name, description, fields, position)
values ('web_application', 'Web application', 'A data-driven web app or system: databases, portals, booking or member systems, internal tools, including rebuilds and upgrades of existing systems.',
$fields$[
  {
    "id": "project_type",
    "label": "Project type",
    "description": "What kind of thing is being built: website, web app, portal, upgrade of an existing system.",
    "default_priority": "critical",
    "question": "What exactly should we build: a new website, a web application, or an upgrade of something you already have?"
  },
  {
    "id": "core_features",
    "label": "Core features",
    "description": "The specific things the product must do for its users.",
    "default_priority": "critical",
    "question": "What are the main things people should be able to do with it?"
  },
  {
    "id": "definition_of_done",
    "label": "Definition of done",
    "description": "How client and builder will agree that the work is finished.",
    "default_priority": "important",
    "question": "How will we know the project is finished? What has to be working on handover day?"
  },
  {
    "id": "content_supplier",
    "label": "Who supplies content",
    "description": "Who provides text, images and data, and by when.",
    "default_priority": "critical",
    "question": "Who on your side will supply the content and data, and by when?"
  },
  {
    "id": "deadline",
    "label": "Deadline",
    "description": "A date, event or deadline the work must be ready for.",
    "default_priority": "important",
    "question": "Is there a date or event this needs to be ready for?"
  },
  {
    "id": "budget",
    "label": "Budget range",
    "description": "The amount the client expects or is able to spend.",
    "default_priority": "important",
    "question": "Do you have a budget range in mind for this?"
  },
  {
    "id": "existing_system",
    "label": "Existing system",
    "description": "What holds the data or runs the process today (Excel, Access, paper, another app).",
    "default_priority": "critical",
    "question": "What do you use for this today, and where is the data kept?"
  },
  {
    "id": "record_volume",
    "label": "Record volume",
    "description": "How many records, users or items the system must handle.",
    "default_priority": "important",
    "question": "Roughly how many records or users will it need to handle?"
  },
  {
    "id": "user_roles",
    "label": "User roles",
    "description": "Who uses the system and what each kind of user is allowed to do.",
    "default_priority": "important",
    "question": "Who will use it, and should different people be able to do different things?"
  },
  {
    "id": "hosting",
    "label": "Hosting and domain",
    "description": "Where the product will run and which domain it uses.",
    "default_priority": "optional",
    "question": "Do you already have a domain name or hosting, or should we arrange them?"
  },
  {
    "id": "maintenance",
    "label": "Maintenance",
    "description": "Who looks after the product after launch, and how.",
    "default_priority": "optional",
    "question": "After launch, who will look after updates and fixes?"
  }
]$fields$::jsonb, 2)
on conflict (slug) do update set
  name = excluded.name, description = excluded.description,
  fields = excluded.fields, position = excluded.position;

insert into public.starter_templates (slug, name, description, fields, position)
values ('general', 'General project', 'Any other client project. Choose this only when no more specific template fits. Its fields are also the base checklist every other template builds on.',
$fields$[
  {
    "id": "project_type",
    "label": "Project type",
    "description": "What kind of thing is being made or delivered.",
    "default_priority": "critical",
    "question": "What exactly should we make or deliver for you?"
  },
  {
    "id": "core_features",
    "label": "Core features",
    "description": "The specific things the result must do or include.",
    "default_priority": "critical",
    "question": "What are the main things it must do or include?"
  },
  {
    "id": "definition_of_done",
    "label": "Definition of done",
    "description": "How client and builder will agree that the work is finished.",
    "default_priority": "important",
    "question": "How will we know the project is finished? What has to be working on handover day?"
  },
  {
    "id": "content_supplier",
    "label": "Who supplies content",
    "description": "Who provides text, images and data, and by when.",
    "default_priority": "critical",
    "question": "Who on your side will supply the content and data, and by when?"
  },
  {
    "id": "deadline",
    "label": "Deadline",
    "description": "A date, event or deadline the work must be ready for.",
    "default_priority": "important",
    "question": "Is there a date or event this needs to be ready for?"
  },
  {
    "id": "budget",
    "label": "Budget range",
    "description": "The amount the client expects or is able to spend.",
    "default_priority": "important",
    "question": "Do you have a budget range in mind for this?"
  }
]$fields$::jsonb, 3)
on conflict (slug) do update set
  name = excluded.name, description = excluded.description,
  fields = excluded.fields, position = excluded.position;

-- END SEED
