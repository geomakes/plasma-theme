# Security Policy

## Supported versions

Security fixes are provided for the latest published release of Plasma Theme.

| Version | Supported |
| --- | --- |
| 1.0.x | Yes |
| Older releases | No |

Upgrade to the latest [GitHub Release](https://github.com/geomakes/plasma-theme/releases) before reporting an issue that
may already have been fixed. Release notes and SHA-256 checksums are published with every release.

## Reporting a vulnerability

**Do not report security vulnerabilities through public issues, discussions, or pull requests.**

Use [GitHub private vulnerability reporting](https://github.com/geomakes/plasma-theme/security/advisories/new) to send
a confidential report to the repository maintainers. Private vulnerability reporting is enabled for this repository.
Reports may be written in English or Spanish.

Please include:

- A clear description of the vulnerability and its impact.
- The affected Plasma Theme version or commit, Pterodactyl Panel version, and PHP version.
- Required configuration or enabled features, such as OAuth, captcha, billing, or uploaded images.
- Step-by-step reproduction instructions or a minimal proof of concept.
- Any prerequisites or limitations on exploitation.
- A suggested fix or mitigation, if known.

Use redacted logs and placeholders for credentials. Never send real OAuth client secrets, billing API keys, user
passwords, session tokens, `APP_KEY` values, or personal data. The maintainer may request additional details through
the private advisory.

## Scope

Plasma is a theme extension for Pterodactyl Panel v2.0.x. Reports are in scope when the root cause is in code or
configuration maintained by this repository, including:

- Authentication, authorization, session, CSRF, or OAuth flaws in Plasma routes and controllers.
- Cross-site scripting, injection, unsafe redirects, or content-security-policy bypasses in Plasma-rendered output.
- Broken access control in admin, client, server, or public routes, including folder, trash, announcement,
  navigation, gallery, and provider endpoints.
- Unsafe file upload, image handling, archive, or path handling in Plasma.
- Server-side request forgery or restrictions bypassed in `app/Egress/`.
- Exposure or improper storage of secrets, including OAuth secrets, billing credentials, and API tokens.
- Vulnerabilities in Plasma's release artifacts, build scripts, or repository automation.

The following are generally out of scope:

- Vulnerabilities in unmodified Pterodactyl Panel core, Wings, the Panel SDK, or third-party extensions. Report those
  to their respective maintainers. If a Plasma change is required to address an upstream issue, private reporting here
  is still welcome.
- The default credentials and public `APP_KEY` documented for the local Docker QA stack. These are intentionally
  test-only and must not be used for a production Panel.
- Missing best-practice headers or scanner findings without a realistic, reproducible impact on supported versions.
- Social engineering, phishing, or attacks against GitHub, the maintainers, or users' infrastructure.

## Research expectations

Good-faith security research is welcome when it respects the following boundaries:

- Test only against your own local QA stack or systems you are explicitly authorized to test.
- Do not access, modify, or exfiltrate data that does not belong to you.
- Do not degrade service, spam users, perform denial-of-service testing, or use social engineering.
- Stop testing and report immediately if you encounter real user data or secrets.
- Give the maintainers a reasonable opportunity to investigate and publish a fix before public disclosure.

## Response and disclosure

The project is maintained on a best-effort basis. Reports are reviewed privately through GitHub Security Advisories;
response times vary with severity and maintainer availability. The maintainer will validate the report, request
clarification when needed, and coordinate remediation, release timing, and public disclosure through the advisory.
Credit will be given unless the reporter prefers to remain anonymous.
