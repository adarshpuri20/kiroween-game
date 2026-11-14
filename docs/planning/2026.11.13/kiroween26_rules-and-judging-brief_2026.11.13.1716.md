# Kiroween 2026: Rules, Requirements and Judging Criteria

**Prepared:** 2026-11-13 17:16 PT, for use in a new project
**Source:** official pages on kiroween.devpost.com (Rules, Overview, FAQ, Resources, Updates). Rules read Nov 11; overview and category text re-checked Nov 13. The Official Rules win over any other page.
**Only change since the rules were published:** Indonesia became eligible (Nov 5 update).

---

## 1. Key dates (Pacific Time)

| What | When |
|---|---|
| Submission period | Oct 30, 2026, 9:00 AM to **Dec 4, 2026, 2:00 PM**. No extensions, no late entries |
| Kiro credit request deadline | Dec 1, 2026, 12:00 PM (form on the Resources tab; ID check required) |
| Credit redemption deadline | Dec 4, 2026; redeemed credits expire Dec 31, 2026, 11:59 PM |
| Judging | Dec 16, 2026, 1:00 PM to Jan 29, 2027, 1:00 PM |
| Winners announced | About Feb 3, 2027, 9:00 AM |
| App must stay testable | Until judging ends, **Jan 29, 2027, 1:00 PM** |

Submissions cannot be changed after the deadline. Drafts can be saved and edited until then.

---

## 2. Eligibility

- Individuals at the age of majority where they live; teams of up to 3; or organizations.
- Excluded: residents of Quebec, Argentina, Australia, Brazil, Italy, Philippines, Russia, Cuba, Iran, North Korea, Syria, Belarus, Crimea, DNR, LNR, the UAE, and other OFAC-sanctioned countries.
- Not eligible: employees, representatives and agents of AWS (Sponsor) or Devpost (Administrator), and their immediate family or household; judges and their employers; affiliates; anyone with a conflict of interest.
- The project must not have been built with financial or preferential support from AWS or Devpost (funding, contract, commercial license).

---

## 3. What to build

- **A working software application built with Kiro** (IDE, CLI, Web and/or Kiro Crew). Too little use of Kiro can disqualify, at the judges' discretion.
- **New projects only:** created during the submission period (from Oct 30). Projects started earlier, including Kiroween 2025 projects, are not eligible. Frameworks, libraries and starter templates are allowed. Any other pre-existing code or work must be disclosed.
- **Functionality:** it must install and run consistently on its intended platform and work as shown in the video and description.
- **Third-party SDKs, APIs and data:** only within their terms and licenses.
- **Multiple submissions:** allowed, but each must be unique and substantially different.

### Categories (pick exactly one)

| Category | Official text |
|---|---|
| **Resurrection** | "Bring your favorite dead technology back to life. Reimagine obsolete tech with today's innovations or solving tomorrow's problems." |
| **Frankenstein** | "Stitch together a chimera of technologies into one app. Bring together seemingly incompatible elements to build something unexpectedly powerful." |
| **Skeleton Crew** | "Build a skeleton code template lean enough to be clear but flexible enough to support various use cases. Show us its versatility with two distinct applications from your foundation." The repo must hold 2 separate folders for the 2 apps |
| **Costume Contest** | "Build any app but show us a haunting user interface that's polished and unforgettable. Bring in spooky design elements that enhance your app's function." |

---

## 4. What to submit (all required)

1. **Category** (one) and any bonus prizes you're entering.
2. **URL to the working app.** It must be free to test, without restriction, until Jan 29, 2027. Put any login and test steps in the judges-only field of the form.
3. **Text description** of features and functionality.
4. **Demo video:**
   - under 3 minutes (judges don't have to watch past 3:00);
   - public on YouTube, with the link in the form;
   - shows the project working on the device it was built for;
   - no third-party trademarks, copyrighted music or other copyrighted material without permission.
5. **Public GitHub repo** (not GitLab or Bitbucket):
   - all source, assets and instructions needed to make it work;
   - an open-source license file that GitHub detects and shows in the About section;
   - the **`/.kiro` directory at the repo root** (specs, hooks, steering). **Never add `/.kiro` or its subfolders to `.gitignore`**; that can disqualify.
6. **Kiro write-up:** how Kiro was used, showing "next-level understanding." The rules' prompts:
   - **Kiro IDE, CLI, Web, Crew:** how did they differ, if you tried several?
   - **Custom agents:** which did you create or use, in which Kiro app, and with what effect?
   - **Agent hooks:** which workflows did you automate, and how did that help?
   - **Spec-driven development:** how did you structure the spec, how did it help, and how did it compare to vibe coding?
   - **Steering docs:** how did steering improve Kiro's responses, and which strategy helped most?
   - **MCP:** what did extending Kiro make possible?
   - **Property-based testing:** what did PBT catch that unit tests missed, and for which requirements?
   - **Kiro powers:** which did you use, and what tooling did they bring in?
7. **Language:** English, or English translations of the video, description and testing instructions.

---

## 5. Judging

**Judges may score from the description, images and video alone, without testing the app.** Judging can use expert panels, peer review, automated AI analysis, or a mix.

### Stage One: pass/fail
The project "reasonably fits the theme" (its category) and "reasonably applies the required tools" (Kiro). **Only entries that pass are scored.**

### Stage Two: five criteria, equally weighted (20% each, 10 points each)

| Criterion | What judges ask |
|---|---|
| **Potential Impact** | Does it make a credible case for solving a real problem for a real audience? Does what's demonstrated address it? How useful, intuitive and accessible is it? Would someone actually use it? |
| **Technological Implementation** | How thoroughly and skillfully is Kiro used? Is there a thoughtful AI development strategy? Were a variety of Kiro tools used to real effect? Does it show deep understanding of Kiro's features? Was there experimentation? |
| **Design** | Is it a complete, coherent product experience, not just a technical proof of concept? Is the design intuitive, polished and intentional? |
| **Innovation / Idea** | How creative and novel is it, and does it differ from existing concepts? Are unusual technologies or public resources (such as datasets) used or combined in a unique way? |
| **Presentation** | Does the video clearly show it working end to end? Does the pitch say what problem it solves, for whom, and why it matters? Is it easy to follow, creative and memorable? |

**Tie-break:** tied entries are re-scored from scratch with a 20-point maximum per criterion, then +10 per further round.

---

## 6. Prizes ($100,000+)

| Prize | Award | Who's eligible |
|---|---|---|
| 1st / 2nd / 3rd overall | $30,000 / $20,000 / $10,000 | Highest scores across all categories |
| Best Resurrection, Frankenstein, Skeleton Crew, Costume Contest | $5,000 each | Highest score in that category |
| Best Startup Project | $10,000 | Founder confirmation, LinkedIn and startup website. The Sponsor decides eligibility |
| Best Ghost of Kiroween Past | $2,000 | Registered for Kiroween 2025 (verified); the project must be new |
| Best Kiro Crew App | $1,000 | A separate, newly built Kiro Crew app in a public GitHub repo under the same account, with a write-up. Judged by the Kiro team on usefulness and innovation, from the top 50 eligible entries |
| Best Student Project (one per category) | $1,500 + 1-year Kiro Pro Max | All team members are students; LinkedIn, student email, year, degree and school for each. Proof may be requested |
| Best Demo | $1,000 | Highest Presentation score among entries in the top 10% overall |
| Bonus Blog (100 winners) | 2,000 Kiro credits | Public post on a third-party blog platform during the submission period, about Kiro and your project, saying it's part of the Kiroween 2026 hackathon |
| Social Blitz (5 winners) | 3 months of Kiro Pro+ | Post on any platform during the submission period that **starts with** `#KiroweenHackathon26`, on your favorite thing about Kiro and how it changed your approach. Judged on original thinking over AI writing, and on the quality of the images or video |

**Limit:** a project can win one overall prize **or** one category prize, plus any number of bonus prizes.

**To receive a prize:** identity and role checks, affidavits and tax forms (W-9 for US residents), returned within 10 business days.

---

## 7. IP and content rules (important for a game)

- The submission must be your original work, solely owned by you, and must not violate anyone's copyright, trademark, patent, contract, privacy or publicity rights.
- Open-source software is allowed if you follow its license and build on and enhance it.
- The video must not contain third-party trademarks, copyrighted music or other copyrighted material without permission.
- **For a Pac-Man-style game:** "PAC-MAN", its characters (Pac-Man, Blinky, Pinky, Inky, Clyde), artwork, sounds and music belong to Bandai Namco. Using them breaks the rules above. Build an **original** maze-chase game with your own name, characters, art and sound. The general genre is fine; their names and assets are not.
- **AWS sponsors the hackathon and gets a non-exclusive license to use your submission for judging.** AWS and Devpost may promote it and use your name and likeness for 3 years.

---

## 8. Useful links

- Official Rules (the final word): https://kiroween.devpost.com/rules
- Overview: https://kiroween.devpost.com/
- FAQ: https://kiroween.devpost.com/details/faqs
- Resources, credits and events: https://kiroween.devpost.com/resources
- Updates: https://kiroween.devpost.com/updates
- Kiroween 2025 gallery, for last year's winners: https://kiroween-2025.devpost.com/project-gallery
- Kiro docs: https://kiro.dev/docs
- Kiro Discord, #kiroween-hackathon: https://discord.gg/kirodotdev
- Questions to the organizers: the hackathon manager's email at the bottom of the Overview page
