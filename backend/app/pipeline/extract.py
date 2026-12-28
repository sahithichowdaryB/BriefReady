"""Step 2 · Requirement extraction (LLM).

The model is asked only for what the client *said*, each with a verbatim quote.
It is never asked what is missing: absence is computed in gaps.py.
"""

from app.pipeline.llm import parse
from app.schemas.brief import Template
from app.schemas.llm import Extraction

SYSTEM = """You extract requirements from a client's request to a freelance web developer.

Rules:
- Only report things the client actually wrote. Never infer, assume or fill gaps.
- Every requirement needs a quote copied character for character from the request.
- Use label "confirmed" when the words settle the decision.
- Use label "unclear" when the client mentions the topic but leaves it open
  (for example "upgrade it" names a change without defining one), and say what is unsettled in "ambiguity".
- Use only field ids from the template. Skip anything that fits no field.
- Quote everything that settles a field, not just part of it. When a field is settled by a list (pages,
  features, deliverables), quote the whole list from its first item to its last, or report one requirement
  per item. Never quote only the last item.
- One passage can settle more than one field. If some of the same words also answer a second field, report a
  separate requirement for that field too. Each field's quote must still cover all of that field's own words,
  even where the two quotes overlap.
- When a field asks what kind of site is wanted (single page, several pages or a redesign), naming separate
  pages settles it: if the client calls at least two different things "pages" (for example "a home page and a
  contact page"), or asks for "pages" and lists them, it is a multi-page site. Report it as "confirmed", say
  "Multi-page site" in the summary, and quote the words that name the pages, not just the words asking for a
  website.
- A list of sections, features or things to show does not settle it: without the client calling them pages,
  they may all belong on one page. Then "a website" alone leaves the kind of site open.
- Asking for a website at all mentions the kind of site. If nothing settles it, report that field as
  "unclear" with the words that ask for the site; do not leave it out.
- A field asking who supplies content or data is settled when the client says where it comes from, and that
  includes reusing what they already have ("keep all the existing content", "use the text from our current
  site"): report it as "confirmed". "Might", "maybe" or "not sure" about reusing it leaves it "unclear".
- If the request says nothing about a field, leave that field out entirely."""


async def extract(text: str, template: Template) -> Extraction:
    fields = "\n".join(f"- {f.id}: {f.label}. {f.description}" for f in template.fields)
    user = (
        f"Template: {template.name}\nFields:\n{fields}\n\n"
        f"Client request:\n<request>\n{text}\n</request>"
    )
    return await parse(SYSTEM, user, Extraction)
