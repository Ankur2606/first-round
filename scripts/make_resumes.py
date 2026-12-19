from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import inch
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
import json, os

OUT = os.path.expanduser("~/build/firstround/public/samples")
os.makedirs(OUT, exist_ok=True)

def build(spec):
    path = os.path.join(OUT, spec["file"])
    doc = SimpleDocTemplate(path, pagesize=LETTER,
                            leftMargin=0.75*inch, rightMargin=0.75*inch,
                            topMargin=0.6*inch, bottomMargin=0.6*inch,
                            title=spec["name"], author=spec["name"])
    base = spec.get("font", "Helvetica")
    accent = spec.get("accent", colors.HexColor("#1a1a1a"))
    name_style = ParagraphStyle("name", fontName=base+"-Bold", fontSize=19, leading=22, textColor=accent, spaceAfter=2)
    role_style = ParagraphStyle("role", fontName=base, fontSize=10.5, leading=13, textColor=colors.HexColor("#333333"), spaceAfter=2)
    contact_style = ParagraphStyle("contact", fontName=base, fontSize=9, leading=12, textColor=colors.HexColor("#555555"), spaceAfter=10)
    head_style = ParagraphStyle("head", fontName=base+"-Bold", fontSize=9.5, leading=12, textColor=accent, spaceBefore=9, spaceAfter=4)
    body_style = ParagraphStyle("body", fontName=base, fontSize=9.5, leading=12.6, spaceAfter=2)
    bullet_style = ParagraphStyle("bullet", fontName=base, fontSize=9.5, leading=12.6, leftIndent=12, bulletIndent=2, spaceAfter=1.5)
    job_style = ParagraphStyle("job", fontName=base+"-Bold", fontSize=10, leading=12.5, spaceBefore=4, spaceAfter=0)
    meta_style = ParagraphStyle("meta", fontName=base, fontSize=9, leading=11.5, textColor=colors.HexColor("#555555"), spaceAfter=3)

    flow = []
    flow.append(Paragraph(spec["name"], name_style))
    flow.append(Paragraph(spec["headline"], role_style))
    flow.append(Paragraph(spec["contact"], contact_style))
    if spec.get("profile"):
        flow.append(Paragraph("PROFILE", head_style))
        flow.append(Paragraph(spec["profile"], body_style))
    flow.append(Paragraph("EXPERIENCE", head_style))
    for job in spec["jobs"]:
        flow.append(Paragraph(job["title"], job_style))
        flow.append(Paragraph(job["meta"], meta_style))
        for b in job["bullets"]:
            flow.append(Paragraph(b, bullet_style, bulletText="•"))
        flow.append(Spacer(1, 3))
    flow.append(Paragraph("SKILLS", head_style))
    flow.append(Paragraph(spec["skills"], body_style))
    flow.append(Paragraph("EDUCATION", head_style))
    for e in spec["education"]:
        flow.append(Paragraph(e, body_style))
    doc.build(flow)

specs = []
specs.append({
 "file": "liam-oconnor.pdf", "name": "Liam O'Connor",
 "headline": "Mortgage marketing consultant | paid social and compliance for brokerages",
 "contact": "Toronto, ON  |  liam.oconnor@example.com  |  (416) 555 0142  |  linkedin.com/in/liamoconnor",
 "profile": "Eight years in and around the Canadian mortgage industry, first as a broker and then as the person brokerages call when their ads keep getting rejected. I write the copy, build the campaigns and keep the whole thing inside FSRA and Advertising Standards rules.",
 "jobs": [
  {"title": "Founder, mortgage marketing studio", "meta": "O'Connor Growth Studio, Toronto  |  2021 to present",
   "bullets": [
    "Run paid social and content for nine mortgage brokerages across Ontario and Alberta, with monthly ad spend between 6,000 and 22,000 dollars per client.",
    "Built the compliance review step every campaign passes before launch: claims about rates, approvals and turnaround times checked against FSRA guidance and the lender's own disclosure rules.",
    "Cut cost per qualified mortgage inquiry from 96 dollars to 41 dollars for the largest client over seven months.",
    "Write and schedule 40 to 60 posts a month across Instagram, Facebook and LinkedIn, including Reels edited in CapCut.",
    "Run monthly client calls with a one page report: spend, leads, funded files, cost per funded file.",
   ]},
  {"title": "Mortgage Agent, Level 2", "meta": "Bridgepoint Financial, Toronto  |  2018 to 2021",
   "bullets": [
    "Closed 41 million dollars in residential mortgages over three years, which is where I learned what a broker actually needs from marketing.",
    "Ran my own Instagram and Facebook lead campaigns and handled every inquiry personally.",
   ]},
 ],
 "skills": "Meta Ads Manager, Google Ads, GA4, HubSpot, Klaviyo, Canva, CapCut, Asana, WordPress. FSRA advertising rules, Mortgage Professionals Canada member.",
 "education": ["Mortgage Agent Licence, Level 2, FSRA, 2018", "BA Communication Studies, York University, 2015"],
})
specs.append({
 "file": "priya-raghunathan.pdf", "name": "Priya Raghunathan",
 "headline": "Marketing lead, mortgage brokerage | content, paid social, lifecycle email",
 "contact": "Mississauga, ON  |  priya.raghunathan@example.com  |  (905) 555 0177",
 "profile": "Marketing lead at a 30 person brokerage. I own the content calendar, the paid social budget and the email lifecycle for 14 mortgage agents, and I sit with compliance before anything goes live.",
 "jobs": [
  {"title": "Marketing Lead", "meta": "Northline Mortgage Group, Mississauga  |  2022 to present",
   "bullets": [
    "Own a monthly budget of 18,000 dollars across Meta and Google for 14 agents, and report cost per application to the owners every month.",
    "Rebuilt the lead follow up in HubSpot with a five email sequence, which lifted booked calls by 31 percent in the first quarter.",
    "Write all short form copy for Instagram, Facebook and LinkedIn, and edit Reels in house.",
    "Work with our compliance officer on every rate and approval claim, and maintain the approved claims library.",
    "Manage two coordinators and a freelance designer.",
   ]},
  {"title": "Digital Marketing Specialist", "meta": "Cedar Realty Partners, Toronto  |  2019 to 2022",
   "bullets": [
    "Ran Meta lead campaigns for a real estate team, 4,000 to 9,000 dollars a month.",
    "Built landing pages in WordPress and tracked conversions in GA4.",
   ]},
 ],
 "skills": "Meta Ads Manager, Google Ads, GA4, HubSpot, Klaviyo, WordPress, Canva, Figma basics. Mortgage advertising compliance, FSRA guidelines.",
 "education": ["Postgraduate Certificate, Marketing Management, Humber College, 2019", "BCom, University of Madras, 2017"],
})
specs.append({
 "file": "daniel-okonkwo.pdf", "name": "Daniel Okonkwo",
 "headline": "Digital marketing specialist | paid social in regulated finance",
 "contact": "Brampton, ON  |  d.okonkwo@example.com  |  (647) 555 0193",
 "profile": "Five years running paid social and landing pages inside regulated financial services. I am comfortable with a compliance queue and with numbers that have to hold up in front of a regulator.",
 "jobs": [
  {"title": "Digital Marketing Specialist", "meta": "Maple Shield Insurance, Toronto  |  2021 to present",
   "bullets": [
    "Manage 40,000 dollars a month on Meta and 12,000 dollars on Google for auto and home insurance lines.",
    "Built and tested 60 landing pages, lifting conversion from 3.1 to 5.4 percent.",
    "Set up GA4 and a server side event pipeline with the engineering team.",
    "Every ad passes a compliance review with legal, including rate claims and disclaimers.",
   ]},
  {"title": "Marketing Coordinator", "meta": "First Meridian Credit Union, Hamilton  |  2019 to 2021",
   "bullets": [
    "Ran member email campaigns in Mailchimp to 48,000 members.",
    "Wrote branch level social posts and managed the content calendar.",
   ]},
 ],
 "skills": "Meta Ads Manager, Google Ads, GA4, Google Tag Manager, Mailchimp, Unbounce, Figma. Financial advertising compliance.",
 "education": ["BBA Marketing, McMaster University, 2019"],
})
specs.append({
 "file": "meera-shah.pdf", "name": "Meera Shah",
 "headline": "Content and social lead for real estate and mortgage brands",
 "contact": "Vancouver, BC  |  meera.shah@example.com  |  (778) 555 0121",
 "profile": "Four years writing and shooting content for real estate and mortgage clients at a boutique agency. I make the Reels, write the captions and keep six client calendars moving at once.",
 "jobs": [
  {"title": "Content and Social Lead", "meta": "Juniper Creative, Vancouver  |  2022 to present",
   "bullets": [
    "Own content for six clients, four of them mortgage brokers, with 30 to 50 posts a month each.",
    "Write all captions and scripts in English, and edit Reels and TikToks in Premiere and CapCut.",
    "Grew one broker account from 1,200 to 14,000 followers in eleven months.",
    "Run boosted posts up to 1,500 dollars a month, but the larger paid campaigns sit with our media buyer.",
    "Shoot on site with clients twice a month.",
   ]},
  {"title": "Marketing Assistant", "meta": "Westcoast Realty Group, Vancouver  |  2020 to 2022",
   "bullets": ["Scheduled social posts, wrote listing descriptions and helped with email newsletters."]},
 ],
 "skills": "Premiere Pro, CapCut, Canva, Later, Meta Business Suite, basic Meta Ads Manager, Mailchimp. Strong short form writing in English.",
 "education": ["Diploma, Communications, BCIT, 2020"],
})
specs.append({
 "file": "ananya-iyer.pdf", "name": "Ananya Iyer",
 "headline": "Performance marketing specialist | Meta and Google for real estate clients",
 "contact": "Bengaluru, India  |  ananya.iyer@example.com  |  +91 98450 55123",
 "profile": "Four years in a performance agency running Meta and Google campaigns for real estate developers and one mortgage broker. I like the numbers and I write my own ad copy.",
 "jobs": [
  {"title": "Senior Performance Specialist", "meta": "Trellis Digital, Bengaluru  |  2022 to present",
   "bullets": [
    "Manage 15,000 dollars a month across nine real estate accounts, including one mortgage broker.",
    "Cut cost per lead by 38 percent for a residential project by rebuilding the audience structure and creative testing.",
    "Write ad copy and brief the design team for 20 new creatives a month.",
    "Report in Google Looker Studio and join client calls every week.",
   ]},
  {"title": "Performance Marketing Associate", "meta": "Blue Kite Media, Bengaluru  |  2020 to 2022",
   "bullets": [
    "Ran Google Search and Meta campaigns for education and insurance clients.",
    "Built landing pages in Unbounce and tracked conversions in GA4.",
   ]},
 ],
 "skills": "Meta Ads Manager, Google Ads, GA4, Looker Studio, Unbounce, Canva, HubSpot. Working knowledge of Indian real estate advertising rules.",
 "education": ["BCom, Christ University, Bengaluru, 2020"],
})
specs.append({
 "file": "sofia-martins.pdf", "name": "Sofia Martins",
 "headline": "Social media coordinator for a mortgage broker",
 "contact": "Calgary, AB  |  sofia.martins@example.com  |  (403) 555 0166",
 "profile": "Three years running the social media for a single high producing mortgage broker. I do the filming, the editing and the posting, and I answer the DMs.",
 "jobs": [
  {"title": "Social Media Coordinator", "meta": "Ridgeline Mortgage, Calgary  |  2023 to present",
   "bullets": [
    "Plan and publish 20 posts a month on Instagram, Facebook and LinkedIn for one broker.",
    "Film and edit Reels on iPhone and CapCut, about eight a month.",
    "Answer direct messages and pass leads to the broker.",
    "Run occasional boosted posts with 300 to 500 dollars of spend.",
   ]},
  {"title": "Marketing Intern", "meta": "Calgary Chamber of Commerce  |  2022 to 2023",
   "bullets": ["Wrote newsletters and helped with event promotion."]},
 ],
 "skills": "Canva, CapCut, Meta Business Suite, Later, Mailchimp. Comfortable on camera.",
 "education": ["BA Communications, University of Calgary, 2022"],
})
specs.append({
 "file": "arjun-kapoor.pdf", "name": "Arjun Kapoor",
 "headline": "Performance marketing manager | D2C and marketplace brands",
 "contact": "Toronto, ON  |  arjun.kapoor@example.com  |  (437) 555 0188",
 "profile": "Seven years buying paid media for consumer brands. I have spent more than four million dollars on Meta and Google and I am used to a hard cost per acquisition target.",
 "jobs": [
  {"title": "Performance Marketing Manager", "meta": "Northbeam Goods, Toronto  |  2021 to present",
   "bullets": [
    "Own 150,000 dollars a month across Meta, Google and TikTok for a home goods brand.",
    "Cut blended CAC by 22 percent in a year through creative testing and a new attribution setup.",
    "Manage two analysts and a creative agency.",
    "Build the weekly performance dashboard in Looker Studio.",
   ]},
  {"title": "Paid Social Specialist", "meta": "Loop Commerce, Toronto  |  2018 to 2021",
   "bullets": [
    "Ran Meta and Pinterest campaigns for six consumer brands.",
    "Wrote ad copy and briefed creative in house.",
   ]},
 ],
 "skills": "Meta Ads Manager, Google Ads, TikTok Ads, Looker Studio, Shopify, Klaviyo, Figma.",
 "education": ["BCom, York University, 2018"],
})
specs.append({
 "file": "rahul-verma.pdf", "name": "Rahul Verma",
 "headline": "Brand marketing manager | banking",
 "contact": "Toronto, ON  |  rahul.verma@example.com  |  (416) 555 0155",
 "profile": "Nine years in brand marketing at a Canadian bank, running large campaigns with agencies. I am looking to move into a smaller team where I can own the whole funnel.",
 "jobs": [
  {"title": "Brand Marketing Manager", "meta": "Continental Bank of Canada, Toronto  |  2019 to present",
   "bullets": [
    "Led three national brand campaigns with budgets above 1.2 million dollars, working with external agencies on TV, out of home and print.",
    "Managed the media agency relationship and the annual planning cycle.",
    "Ran brand tracking studies twice a year.",
    "Worked with legal on disclosure language for every campaign.",
   ]},
  {"title": "Marketing Coordinator", "meta": "Continental Bank of Canada  |  2015 to 2019",
   "bullets": ["Coordinated campaign delivery and managed the marketing budget tracker."]},
 ],
 "skills": "Campaign planning, agency management, brand tracking, budget management, PowerPoint. Working knowledge of Google Analytics.",
 "education": ["MBA, Rotman School of Management, 2015", "BA Economics, University of Waterloo, 2012"],
})
specs.append({
 "file": "emily-chen.pdf", "name": "Emily Chen",
 "headline": "Marketing assistant | fintech startup",
 "contact": "Toronto, ON  |  emily.chen@example.com  |  (647) 555 0134",
 "profile": "Two years in a small fintech marketing team. I write, I schedule, and I am learning paid social properly for the first time.",
 "jobs": [
  {"title": "Marketing Assistant", "meta": "Pace Financial, Toronto  |  2024 to present",
   "bullets": [
    "Schedule social posts in Buffer and write captions for Instagram and LinkedIn.",
    "Help the marketing manager build email campaigns in Mailchimp.",
    "Assisted with one Meta campaign of 2,000 dollars and reported the results.",
   ]},
  {"title": "Intern", "meta": "Pace Financial  |  2023",
   "bullets": ["Wrote blog posts and helped with a webinar."]},
 ],
 "skills": "Buffer, Mailchimp, Canva, Google Sheets, basic Meta Ads Manager.",
 "education": ["BComm, Marketing, Toronto Metropolitan University, 2023"],
})
specs.append({
 "file": "tyler-brooks.pdf", "name": "Tyler Brooks",
 "headline": "Mortgage loan officer moving into marketing",
 "contact": "Ottawa, ON  |  tyler.brooks@example.com  |  (613) 555 0129",
 "profile": "Five years as a mortgage loan officer. I built my own book of business with social media and I want to do that work full time for a team instead of for myself.",
 "jobs": [
  {"title": "Mortgage Loan Officer", "meta": "Capital Home Lending, Ottawa  |  2020 to present",
   "bullets": [
    "Originated 28 million dollars in residential mortgages over five years.",
    "Built a personal Instagram following of 6,000 local buyers and posted three times a week.",
    "Ran my own referral campaign with local realtors.",
   ]},
  {"title": "Sales Associate", "meta": "Ottawa Auto Group  |  2018 to 2020",
   "bullets": ["Sold vehicles and managed the dealership social media account."]},
 ],
 "skills": "Mortgage origination, referral building, Instagram, Canva. No experience with paid advertising platforms or analytics tools.",
 "education": ["Diploma, Business, Algonquin College, 2018"],
})

for spec in specs:
    build(spec)

with open(os.path.join(OUT, "index.json"), "w") as f:
    json.dump([{"file": s["file"], "label": s["name"]} for s in specs], f, indent=2)
print("wrote", len(specs), "resumes")
