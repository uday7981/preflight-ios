# Security

preflight-ios runs locally. It reads your project and build, and (only when you ask) calls Apple's App Store Connect API with your key and fetches the URLs in your config or listing. It never uploads your code.

Found a security problem? Please don't open a public issue. Use GitHub's private vulnerability reporting on this repository (Security › Report a vulnerability).

Keep your App Store Connect `.p8` key out of git: pass it with `ASC_PRIVATE_KEY_PATH` or `ASC_PRIVATE_KEY`.
