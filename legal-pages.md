# Legal & Policy Pages — Draft Content

> ⚠️ IMPORTANT: This is placeholder/draft language for development purposes only.
> It is written to be business-favorable per your request, but it has NOT been
> reviewed by a lawyer. Have an actual lawyer or a legal template service
> (e.g. Termly, Rocket Lawyer, or a local counsel familiar with Indian +
> international consumer law) review and finalize this before taking real
> payments or going live. Consumer protection and payment regulations differ
> significantly between India and other markets you're targeting.

---

## Terms & Conditions (Draft)

1. **Service Description**: Syehere provides a software platform to help
   businesses collect and manage customer feedback and reviews. The service is
   provided "as is" and "as available," without warranties of any kind.

2. **Account Responsibility**: The business owner is solely responsible for
   the accuracy of information provided (business name, logo, Google Review
   link) and for compliance with Google's review policies and any applicable
   local advertising/consumer protection laws.

3. **Acceptable Use**: Businesses may not use the platform to solicit fake
   reviews, manipulate ratings dishonestly, or violate Google's review
   guidelines. We reserve the right to suspend or terminate accounts found in
   violation, without refund.

4. **Service Availability**: We do not guarantee uninterrupted or error-free
   service. Scheduled maintenance or third-party outages (Google, payment
   providers, hosting) may affect availability.

5. **Limitation of Liability**: To the maximum extent permitted by law,
   Syehere and its operators are not liable for indirect, incidental, or
   consequential damages arising from use of the service, including lost
   revenue, lost reviews, or reputational harm.

6. **Changes to Terms**: We may update these terms from time to time. Material
   changes will be communicated via email or in-app notice with at least 30
   days' notice where required by law.

7. **Governing Law**: [To be specified based on where the business is legally
   registered — needs lawyer input given dual India/Global market.]

8. **Customer Page Content**: Businesses are solely responsible for all content
   they add to their customer page (menus, prices, offers, links, Wi-Fi
   details and other text), including its accuracy and legality, and for having
   the rights to any text they use. Content must not be misleading,
   infringing, unlawful, or link to harmful or deceptive sites. We may hide or
   remove content, or suspend the page, at our discretion without notice. Any
   Wi-Fi password added to the page is visible to everyone who opens the page.

---

## Payment Policy (Draft)

1. **Billing**: Paid plans are billed monthly in advance and renew
   automatically until cancelled.

2. **Non-Refundable**: Payments are non-refundable once a billing cycle has
   begun, except where required by applicable law.

3. **Failed Payments**: If a recurring payment fails, a 3-day grace period
   applies. Failure to resolve payment within this window will result in
   service suspension. We are not liable for any business impact resulting
   from suspension due to non-payment.

4. **Upgrades**: Take effect immediately; the new plan's charge (prorated or
   full, per your billing engine's logic) is billed at time of upgrade.

5. **Downgrades**: Take effect at the end of the current billing cycle; no
   partial refund is issued for the unused portion of the higher plan.

6. **Currency & Taxes**: prices are shown in the currency for the visitor's region — ₹ in India,
   $ in the United States and United Kingdom, and $ for every other country (lib/pricing/region.ts).
   Indian payments are collected in ₹ through the payment partner; USD payments are not live yet, so
   international customers can use Free and contact support for a paid plan until they are. Taxes
   (GST, VAT, sales tax) are added where legally required.
   Paid-plan billing for international customers is not yet available; they
   may sign up and use the Free tier only until a second payment provider
   (e.g. Stripe) is added for global/USD billing. Applicable taxes (GST, VAT,
   sales tax) will be added where legally required once international billing
   is live.

---

## Cancellation Policy (Draft)

1. Cancellation requests must be submitted through the in-app cancellation
   form, including a reason for cancellation.

2. Submitting a cancellation request does not immediately terminate the
   account. Our team will review and reach out within 48 hours. Once the
   cancellation is confirmed (or, if it is still undecided 2 days before your
   renewal date, automatically), no further charges are made.

3. Service and access continue uninterrupted through the end of the current
   paid billing cycle, regardless of when the request was submitted. After
   that, your account moves to the Free plan; it is not closed or deleted.

4. No partial-month or pro-rated refunds are issued for cancellation
   mid-cycle.

5. When a paid plan ends, your account moves to the Free plan and your data
   (feedback history, analytics, branding) is kept. Any additional locations
   beyond the Free plan's limit are switched off and kept for a limited period
   (currently {RETENTION_DAYS_AFTER_CANCEL} days) in case you upgrade again, after
   which they and their data are permanently deleted, in line with our Privacy
   Policy. You may delete your whole account at any time.

6. Refunds are not automatic. Any refund is issued at our discretion or where
   required by law, and only by our team after review.

---

## Refund Policy page (Cashfree requirement)
Cashfree needs a refund/return policy page on the website. Publish `/refund-policy` combining the refund rules from the Payment Policy and Cancellation Policy above, and add: "Syehere is a digital service; there is no physical delivery." See `cashfree-approval.md`.

---

## Privacy Policy
Full draft is in `privacy-policy.md` (owner and customer data, processors, retention, security, rights, cookies, breach notice).

### Google-data section
The required wording for connecting a Google Business Profile (Google API Services User Data Policy / Limited Use
statement, AI-provider disclosure, revoke and deletion) is drafted in `google-approval.md` section 8. Paste it into the
Privacy Policy; it must be publicly reachable on the same domain as the homepage.

---

## Still Needed (not drafted here — get a lawyer/template service for these)
- Lawyer review of `privacy-policy.md` (DPDP Act duties, grievance officer, transfer basis, retention periods) and fill every [BRACKET]
- Refund Policy specifics tied to Cashfree/Stripe dispute processes
- Cookie policy if using any tracking/analytics scripts
