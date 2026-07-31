# HTTPS certificates

Run `./scripts/configure.sh` to create an initial self-signed certificate.

Before employees use the application, replace the generated files with a
certificate issued by your company certificate authority:

- `fullchain.pem` — server certificate plus intermediate certificates
- `privkey.pem` — corresponding private key

Protect the private key and never commit it to source control.
