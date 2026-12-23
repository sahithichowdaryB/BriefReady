# Real requests to label (worksheet)

17 public postings found. R01-R10 are pasted and labelled; R11-R17 are still empty.

**Template reference:** the Marketing website fields are project_type, core_features ("Pages and sections"), definition_of_done, content_supplier, deadline, budget, site_goal ("Main visitor action": call, book, sign up...), branding, integrations ("Forms and integrations"), hosting, maintenance ("Updates after launch"). Labels were corrected against this on request.

**Who labelled R01-R10:** Claude, reading each text before the tool had analysed it. Review them: the PDF says "hand-labelled", so you should check each line (and change any you disagree with) before saying so in the README. For each one:

1. Open the URL and copy the **Description** text exactly into the `TEXT` block (the evaluation checks quotes word for word, so do not tidy it).
2. Remove names, emails, phone numbers and links, replacing them with `[REDACTED]`.
3. Fill in the label sheet **before** running BriefReady on it. Do not look at the tool's output first, or the labels are no longer independent.

Label sheet, per decision of the template:
- `settled` = the post states it outright (note the exact words)
- `open` = touched but not settled (hedge, "negotiable", "ASAP")
- `missing` = never mentioned
- Leave a decision out if a careful reader could go either way.

The "Note" lines are my paraphrase to help you pick a template. They are **not** the posting text.

Caveats: several postings are old (7-15 years); some are not web-app work; budgets and dates here are as the pages displayed them. Check each site's terms before publishing the texts; keep them in the repo as test data with the source URL.

---

## R01 Website Design & Development (Freelancer.com)
URL: https://www.freelancer.com/projects/web-design/Website-Design-Development-40807600
Note: 4-page business site, stated $90 budget, 72h deadline after content is supplied. Template: marketing_website
TEXT:
```
Looking for a developer to build a clean, modern, mobile-friendly business website.

Budget: $90 USD
Deadline: Within 72 hours after providing all website text contents.

Pages:
- Home
- About Us
- Services
- Contact (with contact form)

Requirements:
- Responsive, fast-loading design.
- Basic SEO optimization.
- Easy content management.
- Assistance with website setup.

Deliverables:
- Fully functional, deployment-ready website.
- Professional logo matching the website's style (AI-generated designs are perfectly acceptable).
- Basic editing instructions.
```
Labels (field ids of the template named above):
- settled: project_type="business website"; core_features="Contact (with contact form)"; definition_of_done="deployment-ready"; content_supplier="providing all website text contents"; deadline="Within 72 hours"; budget="$90 USD"; integrations="Contact (with contact form)"
- open: maintenance (only "Easy content management")
- touched: branding (asks for a logo, no brand details)
- missing: site_goal is left out (a contact form hints at the action but never says it)

## R02 Small Business Website Design & Development (Freelancer.com)
URL: https://www.fr.freelancer.com/projects/website-design/Small-Business-Website-Design-39122271.html
Note: 5-7 page site modelled on an auto-repair site, "ASAP", budget negotiable. Template: marketing_website
TEXT:
```
Freelance Web Developer Needed – Create a Small Business Website

Project Overview:
We are looking for a skilled freelance web developer to design and build a professional, user-friendly website similar to WilsonsAutomotiveRepair.com. The website will serve as an online presence for our business, providing essential company details, services offered, customer testimonials, and a contact form.

Scope of Work:
• Design a clean, modern, and mobile-friendly website with a similar structure to Wilson’s Automotive Repair.
• Develop approximately 5-7 pages, including:
• Home
• About Us
• Services
• Testimonials (if applicable)
• Contact Us (with an embedded contact form)
• Optimize the site for SEO (basic on-page SEO setup).
• Ensure responsiveness across desktop, tablet, and mobile devices.
• Integrate Google Maps for location visibility (if needed).
• Set up a basic CMS (WordPress, Wix, or a simple no-code solution) for easy future edits.
• Connect a contact form to an email address.
• Ensure fast load times and optimize images.

Preferred Qualifications:
• Proven experience in designing small business websites.
• Proficiency in WordPress, Wix, Webflow, or other relevant platforms.
• Strong understanding of UI/UX best practices.
• Basic SEO knowledge.
• Ability to deliver a polished, professional, and functional website in a timely manner.

Budget & Timeline:
• Budget: Negotiable
• Expected completion: ASAP

```
Labels (field ids of the template named above):
- settled: project_type="website"; core_features="Contact Us (with an embedded contact form)"; integrations="Connect a contact form to an email address"
- open: budget ("Negotiable"); deadline ("ASAP")
- touched: branding ("similar to" a reference site); maintenance ("basic CMS ... easy future edits")
- missing: hosting; content_supplier

## R03 Small Business Website Development (Freelancer.com)
URL: https://www.freelancer.com/projects/website-design/Small-Business-Website-Development-38532072
Note: 6-page informational site, 12-14 photos, explicitly no store or booking. Template: marketing_website
TEXT:
```
I need a professional web developer to create a simple, yet elegant, mobile-friendly website for my small business. The site should be clean and easy to navigate, with a focus on showcasing our products and services. No complex functionalities are required, just a straightforward informational site.

6 TOTAL PAGES
12 TO 14 PHOTOS WILL BE INSERTED THROUGOUT THE WEBSITE

Ideal skills for this job include:
- Proficiency in web development languages such as HTML, CSS, and JavaScript
- Experience in creating mobile-friendly websites
- Ability to design a clean, user-friendly interface

Please note: There is no need for an online store, appointment booking system, or any other complex functionalities. The focus should be on creating a simple, easy-to-use site.
```
Labels (field ids of the template named above):
- settled: project_type="informational site"; core_features="6 TOTAL PAGES"
- touched: content_supplier ("12 TO 14 PHOTOS WILL BE INSERTED")
- missing: site_goal; deadline; budget; hosting; maintenance; branding

## R04 Professional Small Business Website Development (Freelancer.com)
URL: https://www.freelancer.com/projects/web-development/professional-small-business-website
Note: Home/About/Services/Contact, WordPress, SEO, easy to update. Template: marketing_website
TEXT:
```
Project Title: Create a Professional Website for a Small Business

Project Description:

I am looking for an experienced web developer to create a modern, professional, and user-friendly website for my small business.

The website should have an attractive design, easy navigation, and work well on both computers and mobile devices.

Project Requirements:

* Design a modern and professional website.
* Create a homepage, About Us, Services, and Contact pages.
* Make the website mobile-friendly and responsive.
* Ensure fast loading speed.
* Apply basic SEO optimization.
* Make the website easy to update and manage.

Required Skills:

* Website Design
* WordPress
* HTML and CSS
* Web Development
* SEO

Expected Results:

I expect a high-quality website that meets my business needs, looks professional, and provides a good experience for visitors.

I am looking for someone who is creative, responsible, and can complete the project on time.

I look forward to working with a talented freelancer!
```
Labels (field ids of the template named above):
- settled: project_type="website for my small business"; core_features="About Us, Services, and Contact pages"
- open: deadline ("complete the project on time"); definition_of_done ("high-quality website")
- touched: maintenance ("easy to update and manage")
- missing: site_goal; budget; hosting; branding; content_supplier; integrations

## R05 Budget-Friendly Website Development (Freelancer.com)
URL: https://www.freelancer.com/projects/website-design/budget-friendly-website-development
Note: very short; blog-style site from a reference site, time-sensitive, low budget. Template: general / marketing_website
TEXT:
```
I'm looking for a skilled web developer who can create a basic but attractive website for me. The primary purpose of this site will be to serve as a simple blog-like platform, similar to a reference site that I will provide. The project is time-sensitive and budget-constrained, so creativity and efficiency are key.
```
Labels (field ids of the template named above):
- settled: project_type="basic but attractive website"
- open: core_features (only "blog-like platform, similar to a reference site"); deadline ("time-sensitive"); budget ("budget-constrained"); branding ("reference site that I will provide")
- missing: site_goal; content_supplier; hosting; integrations; maintenance; definition_of_done

## R06 Small Business Website Development (Freelancer.com)
URL: https://www.freelancer.com/projects/web-development/small-business-website-development
Note: services, team, testimonials, contact form with spam filter. Template: marketing_website
TEXT:
```
I'm looking for a talented web developer to create a small business website that effectively showcases our services and team. The website should be professional, user-friendly, and designed to engage potential clients.

Key Requirements:
- Develop a small business website with a clean and professional design
- Include a contact form for easy communication
- Feature service listings to highlight our offerings
- Display customer testimonials to build trust and credibility
- Implement a spam filter to protect the contact form
- Incorporate links and pictures of our team to personalize the site
```
Labels (field ids of the template named above):
- settled: project_type="small business website"; core_features="service listings"; integrations="spam filter"
- open: branding ("clean and professional design")
- missing: deadline; budget; hosting; maintenance; definition_of_done

## R07 Small Business Website (Non-Technical Client) (PeoplePerHour)
URL: https://www.peopleperhour.com/freelance-jobs/design/web-design/small-business-website-non-technical-client-4404203
Note: consulting business, brochure site, GDPR banner, 3-4 weeks, £500-£2,000. Template: marketing_website
TEXT:
```
I run a small business and need a professional, clean, and modern website to represent my services online. I’m not technical or design-savvy, so I need someone who can guide me through the process and handle everything from design to launch.
Project Requirements
1. Website Structure
Please design and build a small brochure-style website with the following pages:
- Home
- About Us
- Services (can be one page or a few if needed)
- Contact (with contact form and embedded map)
2. Design
- Clean, professional layout suitable for the consulting industry.
- Must look good on both desktop and mobile (responsive design)
- Branding: I will need help choosing colours, fonts
- Modern and trustworthy feel — no clutter
3. Functionality
- Contact form with email notifications
- Google Maps embed (if needed)
- GDPR cookie banner
- Optional: basic blog or news page (nice to have)
4. Content
- I can supply basic text or bullet points, but I’d appreciate help writing or refining copy if offered
- Please include royalty-free stock images or guide me on image sourcing
5. SEO & Performance
- Basic SEO setup (title tags, meta descriptions)
- Fast loading
- Google Search indexing ready
6. Technical Setup
- I’ll need help setting ensuring that all is up and running with my existing website host. Site should be easy to update or maintain — ideally using WordPress, Squarespace, or similar CMS
Deliverables
- Fully functional website live on my domain
- Editable CMS (e.g., WordPress)
- Short training or guide on how to make basic updates
- Support for 30 days after launch (if included)
Budget & Timeline
- Budget: £500–£2,000 depending on complexity and support.
- Timeline: Ideally within 3–4 weeks from start
```
Labels (field ids of the template named above):
- settled: project_type="brochure-style website"; core_features="Contact (with contact form and embedded map)"; hosting="existing website host"; budget="£500–£2,000"; definition_of_done="live on my domain"; integrations="email notifications"
- open: deadline ("Ideally within 3–4 weeks"); branding ("I will need help choosing colours, fonts"); content_supplier ("I can supply basic text or bullet points, but I'd appreciate help"); maintenance ("Support for 30 days after launch (if included)")

## R08 Comprehensive Club Management Software (Freelancer.in)
URL: https://www.freelancer.in/projects/web-development/comprehensive-club-management-software
Note: nine-part club platform (membership, POS sync, events, access control). Template: web_application
TEXT:
```
Project: Integrated Website & Club Management System for a Club
We require a unified platform covering website, membership, POS, events, finance, and access control.
1. Website & Member Portal
Responsive website with public pages (About, Facilities, Events, Membership, Contact) and secure member login/dashboard integrated with backend systems.
2. Membership Management
Support 15 membership types, onboarding/approvals, subscription tracking, renewals, billing, and payment history.
3. POS Integration
Integrate with Pocket POS to sync member transactions, billing, and reporting.
4. Event Management
Create/manage events: member-only, member-sponsored guests, and open guest events. Includes registration, ticketing, payments, and attendance tracking.
5. Guest Management
Guest registration with entry fee collection, member-linked approvals, and rule-based access per event. Optional QR-based guest passes.
6. Finance & Vendor Management
Track revenue and expenditure, event-level budgeting, vendor onboarding, and payment tracking. Integrated with POS and events.
7. Access Control & FRS
Integrated system using Facial Recognition (FRS), RFID cards, and virtual ID cards. Sync member data/photos to devices, enable real-time access validation, and print RFID cards.
Track all member/guest entry-exit with timestamps, member-guest linkage, and full audit logs. Support multiple entry points.
8. Admin & Reporting
Central dashboard with insights on membership, revenue, events, and access logs. Exportable reports.
9. Security
Role-based access, secure data/biometric handling, and audit trails.
```
Labels (field ids of the template named above):
- settled: project_type="Integrated Website & Club Management System"; core_features="15 membership types"
- touched: existing_system ("Integrate with Pocket POS"); user_roles ("Role-based access", roles not named)
- missing: record_volume; deadline; budget; hosting; maintenance; content_supplier; definition_of_done

## R09 Website Designer / Programmer needed (PeoplePerHour)
URL: https://www.peopleperhour.com/freelance-jobs/technology-programming/website-development/website-designer-programmer-needed-109143
Note: CMS plus membership database, 150 members, 1,500 emails. Template: web_application
TEXT:
```
We are looking for a site that they can edit the only the text on the page.
We want the site cms to handle a membership database that allows for members to Apply/renew online and want the system to generate a statement for each member and email it once a year at a predetermined date.
We currently have 150 members
We will need reports on membership
We do not want them to be able to update or change their own records as the current site
The graphics, layout and color does not have to be manageable in the cms
We have limited graphics that we want to use from an existing site.
It would need to have a calendar, managed by the admin that allows for lists of upcoming events to be displayed as well as a day and 30 day view option.
We want pages to run our members houses on a “tour of homes” style page. For an example, please view the following link. http://www.hillcountrytourofhomes.com/2011/tour_homes.html We would like a more updated and attractive layout to this simple page. The only person to add or modify data this will be the admin for the website. The members will have to submit their information to the admin to be added to the “tour”.
We have approximately 1500 email addresses that receive emails. They are classified as members, different councils types and task force types, ect. They will need to be able to push a button to generate an email list that can send out an email to each category type. For example, if they have an email blast to send to members, you can select members only. For an email to the finance committee, ect….. They do not want their emails to be flagged as spam.
We do not want too much in the cms area to look at. We did not opt to use a template with free cms as we want the availability to add and change without restrictions.
```
Labels (field ids of the template named above):
- settled: project_type="membership database"; core_features="Apply/renew online"; record_volume="150 members"; user_roles="managed by the admin"
- touched: existing_system ("the current site"); content_supplier ("limited graphics that we want to use from an existing site")
- missing: deadline; budget; hosting; maintenance; definition_of_done

## R10 Freelance Web Developer for Community Website (PeoplePerHour)
URL: https://www.peopleperhour.com/freelance-jobs/technology-programming/website-development/freelance-web-developer-for-community-website-3911838
Note: no-code community site, memberships, courses, gamification, $250. Template: web_application
TEXT:
```
We are looking for a skilled freelancer who can develop a 'NO CODE’ website using plug-ins with the following features:

• User login/membership
• WhatsApp PIN verification
• Creation of video courses with quizzes and certificates
• Event Listings
• Challenges & Projects
• Native integration with event platforms like Zoom.us
• Gamification - virtual currency & leaderboards
• Referral system for members to refer others in exchange for virtual currency
• In-app notifications

Here are some plugins that could fit our requirements/features:

• WPForms
• Elementor
• Memberpress

Note: You can propose plugins that fit our requirements.

The website/web app must be built using no-code such as WordPress and store data in a database that can be accessed by a corresponding mobile app (mobile app development will be a separate project). The website/web app should be responsive and user-friendly.
```
Labels (field ids of the template named above):
- settled: project_type="'NO CODE' website"; core_features="User login/membership"
- touched: existing_system ("corresponding mobile app")
- missing: record_volume; user_roles; deadline; budget; hosting; maintenance; content_supplier; definition_of_done

