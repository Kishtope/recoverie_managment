[Skip to content](https://ituring.ai/recovery-agent-calling-hours-8am-7pm-rule/#content)

September 22, 2026

# [The 08:00 to 19:00 Rule: Building Calling-Hours Compliance Into Recovery Workflows](https://ituring.ai/recovery-agent-calling-hours-8am-7pm-rule/)

10 min. read

- AI Governance, Regulatory Compliance

![](https://ituring.ai/wp-content/uploads/2025/11/Ellipse-2-1.svg)

10 min. read

![Abstract glass capsules releasing floating clocks, symbolizing time-sensitive regulatory deadlines and compliance requirements.](https://ituring.ai/wp-content/uploads/2026/09/The-0800-to-1900-Rule.webp)

#### Table of Contents

## **TL;DR**

- The 8am to 7pm calling window comes from Paragraph 100 of the RBI (NBFC – Responsible Business Conduct) Directions, 2025, listed there as a prohibited coercive practice. It is not a standalone scheduling permission.
- The rule traces to a 2006 RBI circular requiring agent training on “hours of calling,” with the specific numeric window added later and consolidated in 2025.
- Genuine compliance requires distinguishing inbound, borrower-initiated contact from outbound, agent-initiated contact, and logging both with exception tags.
- A system that blocks outbound dialing but allows SMS or app notifications after 7pm has followed the letter of the voice-call rule while missing its evident intent.
- No source extends the same numeric window to SMS, email, or app push. Treat that as an open operational judgment call rather than an assumed parity.
- iTuring’s autonomous outreach agents enforce timing at the point of execution, with immutable, timestamped, direction-tagged logs built for audit.

## **Most Compliance Teams Read the Calling-Hours Rule Backward**

Ask a collections operations lead what the 8am to 7pm rule means, and most will describe it as a permitted calling window: agents can dial between those hours, full stop. That reading misses where the rule actually sits.

Paragraph 100 of the RBI (NBFC – Responsible Business Conduct) Directions, 2025, lists calling outside 8am to 7pm alongside persistently calling a borrower and using threatening or abusive language, all under the heading of prohibited coercive recovery practices. The calling-hours rule wasn’t written as a scheduling permission that happens to have consequences attached. It was written as a conduct standard, and the time boundary is one expression of that standard.

The distinction matters operationally. A scheduling rule invites a system that simply gates the dialer clock. A conduct rule invites a system that treats timing as one signal among several for detecting harassment, alongside frequency, tone, and channel. Recovery agent calling hours conduct compliance software built around the first reading will pass a narrow audit and fail the actual regulatory intent.

## **Where the 8am-7pm Figure Actually Comes From**

The lineage runs further back than most compliance teams realize. RBI’s 2006 circular (DBOD.No.BP.40/21.04.158/2006-07) on recovery agent conduct required lenders to train agents on “hours of calling” as part of fair-practice obligations. That circular set no numeric window at all, it left the standard to internal policy and general fair-conduct principles.

The specific 8am to 7pm figure entered through later RBI guidance in 2022 and was consolidated into Paragraph 100 of the 2025 Directions. Paragraph 91 of the same 2025 Directions sets a separate, tighter 9am to 6pm window for microfinance loan recovery specifically, which we covered in post six of this series.

One sourcing note worth stating plainly: the Paragraph 100 wording used here is confirmed through a secondary legal-summary source (Taxguru), not independently verified against RBI’s own primary published PDF. Teams building policy or software logic on this citation should verify the paragraph number and exact language against RBI’s primary text before treating it as settled.

![Infographic explaining RBI’s 08:00–19:00 calling window, highlighting prohibited calls outside these hours, persistent calling, and threatening language under Paragraph 100.](https://ituring.ai/wp-content/uploads/2026/09/the-rule-behind-the-rule-1080x1570-2-704x1024.webp)

## **Why Compliance Teams Get Conflicting Answers When They Search This**

Search the rule and the results are inconsistent in a specific way. Some sources cite 8am to 7pm correctly. Others conflate it with a separate, older BCSBI-era “7am to 7pm” banking convention that governs a different context entirely. Almost none of the top results cite the actual paragraph number, which means most compliance teams are working from paraphrase rather than source.

Most of the content that does rank is written for consumer-rights audiences explaining what borrowers can complain about, not for compliance or operations teams building enforcement logic. That leaves the specific, paragraph-cited, operations-focused version of this rule underserved, and it’s the reason recovery agent calling hours conduct compliance software searches surface so much generic advice.

## **What the Rule Does and Doesn’t Cover**

Paragraph 100 governs the timing of outbound call dispatch. It says nothing about call duration. No source reviewed addresses what happens when a call begins at 6:55pm and runs fifteen minutes past the window. That scenario is genuinely open and unaddressed by current guidance, which makes it a gap for internal policy to close rather than a question with a regulatory answer.

The rule also doesn’t extend, in any source found, to SMS, app push notifications, or email. Paragraph 91’s microfinance provisions address the content of messages, not their timing. Applying the same 8am to 7pm clock to non-voice channels is a defensible operating decision many lenders will reasonably make, but it should be documented as a policy choice. It is not yet a regulatory requirement already in force.

## **Four Things a Genuinely Compliant System Actually Needs**

Recovery agent calling hours conduct compliance software has to do more than gate a dialer. The regulation states an outcome: borrowers shouldn’t be harassed through recovery contact. What follows is inference about what actually prevents violating that outcome. It is not a claim that RBI mandated specific software behavior.

**Multi-channel enforcement, not single-channel gating.** A system that blocks outbound dialing but allows SMS or app notifications after 7pm has followed the letter of the voice-call rule while missing its evident anti-harassment intent. Timing controls need to apply consistently across every outreach channel an agent or agentic system can use.

**Direction-aware logging.** Inbound, borrower-initiated contact after 7pm is legally distinct from outbound, agent-initiated contact. A system that logs all contact as one undifferentiated stream will misread legitimate borrower callbacks as violations, or worse, fail to distinguish them during an audit. Every record needs a direction tag.

**Third-party and agency-level enforcement.** As covered in this series’ earlier posts on agency due diligence and disclosure, responsibility for recovery agent conduct sits with the regulated entity, not just the outsourced agency. Agency-side call timing has to flow into the lender’s own system of record to be defensible in an audit. It should not sit siloed in the agency’s separate systems.

**Immutable, timestamped audit logging with exception tags.** Legitimate late inbound contact needs to be visible as an exception, timestamped and tagged, rather than either hidden or flagged as a false violation. The log itself needs to be tamper-evident to hold up under RBI’s 2024 MRM-style expectation of explainability on demand.

This is where the underlying execution model matters more than a policy layer bolted on top. iTuring’s platform runs outreach through 23 autonomous agents that predict a borrower’s risk profile, personalize the outreach approach, and execute the contact autonomously, with timing rules enforced at the point of execution itself rather than checked after the fact by a separate compliance module. A rule enforced at dispatch time, across every channel the agent can use, produces a cleaner audit trail than a rule enforced by a downstream monitoring layer trying to catch what already happened.

## **What This Looks Like in Practice**

In a working deployment, a churn or delinquency model flags an account for outreach at 6:40pm. The agentic system checks channel-specific timing rules before dispatch, holds the outbound voice contact until the next permitted window, and logs the hold with a timestamp and reason code. If the borrower calls in at 7:30pm the same evening, that contact is logged separately as inbound and tagged as an exception, not folded into the outbound record. None of this requires a compliance officer to review each contact manually. The constraint is built into how the agent decides when to act, rather than applied as a separate check afterward.

## **Reviewing How Your Own Outreach Timing Actually Gets Enforced**

Most collections teams already have a calling-hours policy written down somewhere. Fewer can produce, on request, a direction-tagged, timestamped log showing that policy held across every channel and every agency touchpoint for a given borrower. If that gap sounds familiar, it’s worth a conversation about how iTuring’s autonomous outreach agents enforce timing at the point of execution rather than as a downstream check. Reach out to see how the logging holds up against your own audit requirements.

Frequently Asked Questions

01

### What is the RBI rule on recovery call timing, and where is it written?

+

The rule appears in Paragraph 100 of the RBI (NBFC – Responsible Business Conduct) Directions, 2025, which lists calling borrowers outside 8am to 7pm as a prohibited coercive recovery practice, alongside persistent calling and threatening language. This wording is confirmed via a secondary legal-summary source and has not been independently verified against RBI's primary published text, so lenders should confirm the exact paragraph against RBI's own document before relying on it for policy design.

02

### Does the 8am-7pm window apply to all lenders, or only NBFCs?

+

The Directions cited here are specific to NBFCs. Banks and other regulated entities operate under related but separately issued fair-practice and recovery-agent conduct guidance, and the exact wording may differ by entity type. Confirm the applicable circular for your license category before setting policy.

03

### Is the calling-hours window different for microfinance loans?

+

Yes. Paragraph 91 of the same Directions sets a tighter 9am to 6pm window specifically for microfinance loan recovery, alongside separate restrictions on message content. This is covered in more detail in post six of this series.

04

### Can a borrower call the lender back outside the 8am-7pm window?

+

Yes. The rule as written governs outbound, agent-initiated contact. A borrower calling in after 7pm is inbound and initiated by the borrower, a legally distinct category. Compliance systems need to tag call direction to avoid misreading legitimate inbound contact as a violation.

05

### Does the calling-hours rule cover SMS, app notifications, or email, or only voice calls?

+

No source reviewed for this post extends the numeric 8am to 7pm window to SMS, email, or app push. Paragraph 91's microfinance provisions address message content rather than message timing. Extending the same clock-based window to non-voice channels is a reasonable operational judgment call. It is not a settled regulatory requirement, and should be documented as a policy decision.

06

### What happens if a call starts before 7pm but the conversation runs past it?

+

No source addresses this scenario directly. The rule as written appears to govern the timing of call dispatch rather than call duration. This is a genuinely open question, and lenders should treat it as a gap to close through internal policy rather than wait for explicit regulatory clarification.

07

### Who is responsible if a third-party collections agency violates the calling-hours rule, the agency or the lender?

+

Responsibility for recovery agent conduct sits with the regulated entity, not just the outsourced agency. Agency-side call timing needs to flow into the lender's own system of record to be audit-defensible, a point covered further in this series' earlier posts on third-party due diligence and disclosure.

08

### What does "genuine" calling-hours compliance software actually need to do beyond blocking outbound dispatch after hours?

+

At minimum: enforce timing across every outreach channel rather than voice calls alone, tag every contact record with direction (inbound or outbound), extend enforcement to third-party agency activity feeding into the lender's own log, and maintain immutable, timestamped records with exception tags for legitimate late inbound contact.

09

### What records does a lender need to produce to prove calling-hours compliance in an RBI audit?

+

A defensible record set includes timestamped logs of every outbound contact attempt across channels, direction tagging distinguishing inbound from outbound contact, agency-level activity logs where recovery is outsourced, and an immutable audit trail that cannot be edited retroactively.

#### About the Author

[![](https://ituring.ai/wp-content/uploads/2025/11/Mohammed-Nawas-M-P.png)\\
\\
Mohammed Nawas M P\\
\\
**Co-Founder & VP Product Development**\\
\\
Mohammed Nawas is Co-Founder and Vice President of R&D and Product Development at iTuring.ai. \\
\\
He writes about product innovation in AI platforms, translating customer needs into technical roadmaps, building cloud-native architectures for financial services, and the iterative process of turning feedback into features. \\
\\
Nawas thinks the best products are built through conversation, not just code.](https://ituring.ai/post_author/mohammed-nawas-m-p/)

#### Table of Contents

### Share this resource

## Latest Articles

[View All](https://ituring.ai/resources/?_content-type-tag=blog)

![](https://ituring.ai/wp-content/uploads/2026/11/dimage75-scaled.webp)

November 12, 2026

## [Can Your Bank Solve a Customer’s Problem Before They Ask?](https://ituring.ai/can-your-bank-solve-a-customers-problem-before-they-ask/)

- Collections & Recovery

5 min. read

![Installing brakes on autonomous AI in banking, highlighting the shift from advice to action, graduated controls instead of a kill switch, predictive monitoring of AI, the AI Controller role, and autonomy governance for banks.](https://ituring.ai/wp-content/uploads/2026/11/Valsans-Article.webp)

November 5, 2026

## [Before You Give AI the Keys, Install the Brakes](https://ituring.ai/before-you-give-ai-the-keys-install-the-brakes/)

- AI Governance, Model Risk & Validation

10 min. read

![Credit union loss mitigation under NCUA examination, highlighting Supervisory Letter 13-02 workout policy, the shift from TDR to ASC 310-20, modification-frequency limits, and 2026 priorities.](https://ituring.ai/wp-content/uploads/2026/10/blog-104-cover-loss-mitigation.webp)

October 23, 2026

## [Loss Mitigation Under NCUA Examination](https://ituring.ai/credit-union-loss-mitigation-ncua/)

- Collections & Recovery, Credit Risk Management, Regulatory Compliance

5 min. read

## See governance at work, not on slides.

In 15 minutes, walk through lineage, approvals, and traceability on a live flow for risk, fraud, collections, or growth – no decks, no pitch.

[See The Platform](https://ituring.ai/discovery-call/)

![](https://ituring.ai/wp-content/uploads/2025/11/AICPA.png)

![](https://ituring.ai/wp-content/uploads/2025/11/Line-2.png)

![](https://ituring.ai/wp-content/uploads/2025/11/image-85.png)

![](https://ituring.ai/wp-content/uploads/2025/11/Line-2.png)

## 15

banks and insurers live

![](https://ituring.ai/wp-content/uploads/2025/11/Line-2.png)

## 200

use case solutions

![](https://ituring.ai/wp-content/uploads/2025/11/CTA.png)

![](data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%20776%20936'%3E%3C/svg%3E)

##### Tarika Bhutani

Senior Director – Sales and Marketing Operations

Tarika is a market development leader driving global growth through strategic partnerships and go-to-market initiatives.

She focuses on expanding enterprise adoption of AI solutions across international markets, working closely with partners and clients to enable data-driven transformation.

Her work centres on scaling enterprise AI through partner-led growth and direct customer engagement, supporting organisations in implementing impactful, data-driven solutions worldwide.

![](data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%20776%20936'%3E%3C/svg%3E)

##### Rajnish Ranjan

Vice President, Head – Data Science

Rajnish brings over two decades of experience leading data-driven transformation across Fortune 500 organisations.

His career spans senior roles at HSBC, Zafin, Cisco, TCS, Nielsen, iQuanti, Symphony, Supervalu, and Harman, delivering measurable cost savings, operational efficiencies, and revenue growth.

With experience across banking, retail, telecom, pharma, CPG, and digital marketing, he leads cross-functional teams at iTuring.ai to deliver advanced analytics, machine learning, and AI solutions.

![](data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%20776%20936'%3E%3C/svg%3E)

##### Aishwarya Hegde

VP Operations & Content Head

Aishwarya has been instrumental in building iTuring.ai from inception and continues to manage core operations across the organisation. Her responsibilities span project operations, financial planning, and evaluating future expansion opportunities.

Prior to iTuring.ai, she worked with Market Probe and WNS Research & Analytics, delivering high-impact decision support and actionable analytics for IBM with a record of zero errors.

Aishwarya holds a postgraduate degree in Data Science and Machine Learning from Manipal University.

![](data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%20776%20936'%3E%3C/svg%3E)

##### Bryan McLachlan

Managing Director – Africa

Bryan has 30 years of experience driving innovation and growth across technology, banking, insurance, and retail.

Prior to iTuring.ai, he held executive leadership roles at Instant Life, AIG, Nedbank, FNB, and TransUnion. He focuses on enabling enterprises to adopt AI and machine learning within trusted, governed, and risk-managed frameworks.

Bryan holds a Master’s degree in Commerce from the University of Johannesburg.

![](data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%20776%20936'%3E%3C/svg%3E)

##### Mohammed Nawas M P

Co-Founder, VP Product Development

Nawas brings 20 years of experience in designing and delivering cloud-native software and data systems. He has held senior technology roles at HCL, Radisys, Kyocera, and Mindtree, leading large development teams and complex product builds.

At iTuring.ai, he oversees product roadmap and customer delivery, applying cloud-first thinking, deep systems expertise, and a focus on building robust, scalable AI solutions that challenge industry norms.

He is a graduate of Rajiv Gandhi Institute of Technology.

![](data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%20776%20936'%3E%3C/svg%3E)

##### Amit Kumar

Co-Founder, VP Product Engineering

Amit is a technology architect with over 18 years of experience designing data-intensive systems and enterprise analytics platforms. He has built highly scalable products across open architecture models and virtualised infrastructure, aligning deep technical detail with business requirements for AI and ML solutions.

Prior to iTuring.ai, he held senior technical roles at Radisys and Aricent. Amit leads platform architecture with a focus on governance, lineage, and traceability.

He holds a First Class with Distinction BTech in Computer Science from Cochin University.

![](data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%20776%20936'%3E%3C/svg%3E)

##### Valsan Ponnachath

President, COO and Co-founder

Valsan brings over two decades of global leadership across sales, professional services, and product operations in technology and SaaS enterprises.

Prior to iTuring.ai, he held senior executive roles at Fiserv, Cisco, and Sun Microsystems, most recently serving as Senior Vice President at Fiserv overseeing global system integration and international professional services. Based in California, he leads iTuring.ai’s growth in the Americas.

Valsan holds an MBA from the University of Nebraska and a BE in Computer Science from Bangalore University.

![](data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%20776%20936'%3E%3C/svg%3E)

##### Suman Singh

Founder & CEO

Before founding iTuring.ai in 2019, Suman led analytics at Zafin and Fiserv as CAO and General Manager Analytics, delivering enterprise-scale solutions still running in production.

His work includes fraud detection systems saving clients over $19M, patented Customer Relationship Score methodology, and price optimisation recognised by the INFORMS Edelman Award (2014). He has authored multiple research papers and pioneered the data-to-value approach.

Suman holds a Master’s in Statistics from CCS HAU and a Bachelor’s in Agricultural Engineering from BHU.