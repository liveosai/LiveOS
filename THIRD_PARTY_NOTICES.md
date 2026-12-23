# LiveOS HIA – Third-Party Notices

Stand: 23. Dezember 2026

The current HIA chat surface uses the following third-party components. Transitive dependencies and provider terms must be rechecked whenever a version or delivery path changes.

| Component | Use in the current surface | License / information |
|---|---|---|
| Supabase JavaScript Client | Authentication, private conversation sync and account preferences; pinned version `@supabase/supabase-js@2.119.2` | MIT License: https://github.com/supabase/supabase-js/blob/master/LICENSE |
| jsDelivr | CDN delivery of the Supabase JavaScript client | Privacy information: https://www.jsdelivr.com/terms/privacy-policy |
| GitHub Pages / GitHub | Static website hosting and source repository | Privacy information: https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement |

The PIN workflow uses the browser's built-in Web Crypto API. It does not load an additional cryptography library.

## Own project materials

LiveOS project contributions may be protected by copyright where the legal requirements are met and the relevant rights belong to the respective rights holder. This repository does not grant a blanket open-source license for the complete LiveOS project. Public visibility of the repository is not a general permission to reuse or redistribute its contents.

Third-party software, trademarks and platform rights remain with their respective owners.

## Before model integration

The HIA training artifacts and model runtime are developed separately from the active chat surface. Before adding model files, runtime libraries or model providers to the website, document the exact versions, licenses, data flows and any additional recipients here and in the privacy information.
