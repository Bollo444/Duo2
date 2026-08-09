# Security Policy

## Supported Versions

We release patches for security vulnerabilities regularly. Here's which versions are currently supported:

| Version | Supported          |
| ------- | ------------------ |
| 1.0.x   | :white_check_mark: |
| < 1.0   | :x:                |

## Reporting a Vulnerability

We take the security of DuoConnect seriously. If you believe you've found a security vulnerability, please follow these steps:

### How to Report

1. **DO NOT** create a public GitHub issue for the vulnerability
2. Report via [GitHub Security Advisories](https://github.com/Bollo444/duoconnect/security/advisories)
3. Include as much information as possible:
   - Description of the vulnerability
   - Steps to reproduce
   - Potential impact
   - Suggested fix (if any)

### What to Expect

- **Initial Response**: Within 48 hours, you'll receive a confirmation that we received your report
- **Status Updates**: We'll provide updates every 5 business days
- **Resolution Timeline**: We aim to resolve critical issues within 7 days

### Disclosure Policy

- Please allow us 90 days to address the issue before public disclosure
- We'll work with you to coordinate disclosure timing
- We'll credit you for the discovery (unless you prefer to remain anonymous)

## Security Best Practices

### For Users

1. **Environment Variables**: Never commit `.env` files or expose API keys
2. **Supabase Keys**: 
   - Use publishable key in frontend (safe)
   - Keep service role key secret (backend only)
3. **Authentication**: Enable app lock for additional security
4. **Updates**: Keep your installation up to date

### For Contributors

1. **Dependencies**: Keep npm packages updated
2. **Code Review**: All PRs are reviewed for security issues
3. **Secrets**: Never commit secrets, keys, or credentials
4. **Input Validation**: Always validate user inputs

## Security Features

- ✅ Supabase Authentication with RLS (Row Level Security)
- ✅ Environment variable protection
- ✅ App lock feature available
- ✅ Private by default (couple-only access)
- ✅ No data sharing with third parties

## Past Security Advisories

For a list of past security advisories, see our [GitHub Security Advisories](https://github.com/Bollo444/duoconnect/security/advisories).

## Contact

For security-related questions, please open a discussion on GitHub or report via Security Advisories.

---

**Thank you for helping keep DuoConnect safe!** 🔒
