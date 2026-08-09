# Contributing to DuoConnect

First off, thank you for considering contributing to DuoConnect! It's people like you that make DuoConnect such a great tool for couples to stay connected.

## Code of Conduct

This project and everyone participating in it is governed by our [Code of Conduct](CODE_OF_CONDUCT.md). By participating, you are expected to uphold this code.

## How Can I Contribute?

### Reporting Bugs

Before creating bug reports, please check the existing issues as you might find out that you don't need to create one. When you are creating a bug report, please include as many details as possible:

* **Use a clear and descriptive title**
* **Describe the exact steps to reproduce the problem**
* **Provide specific examples to demonstrate the steps**
* **Describe the behavior you observed and what behavior you expected**
* **Include screenshots if possible**
* **Include browser/device information if applicable**

### Suggesting Enhancements

Enhancement suggestions are tracked as GitHub issues. When creating an enhancement suggestion, please include:

* **Use a clear and descriptive title**
* **Provide a detailed description of the suggested enhancement**
* **Explain why this enhancement would be useful**
* **List some examples of how this enhancement would be used**

### Pull Requests

* Fill in the required template
* Follow the project's coding conventions
* Include appropriate tests
* Update documentation as needed
* Test your changes thoroughly

## Development Setup

### Prerequisites

* Node.js (v18 or higher)
* npm or bun
* A Supabase account and project

### Local Setup

1. **Fork the repository**
2. **Clone your fork:**
   ```bash
   git clone https://github.com/your-username/duoconnect.git
   cd duoconnect
   ```

3. **Install dependencies:**
   ```bash
   npm install
   ```

4. **Set up environment variables:**
   ```bash
   cp .env.example .env
   # Edit .env with your Supabase credentials
   ```

5. **Run database migrations:**
   - Go to your Supabase SQL Editor
   - Run the migrations in `supabase/migrations/`

6. **Start development server:**
   ```bash
   npm run dev
   ```

## Coding Guidelines

### Code Style

* Use TypeScript for all new code
* Follow ESLint rules (run `npm run lint`)
* Use functional components with hooks
* Keep components small and focused

### Commit Messages

* Use the present tense ("Add feature" not "Added feature")
* Use the imperative mood ("Move cursor to..." not "Moves cursor to...")
* Limit the first line to 72 characters or less
* Reference issues and pull requests after the first line

### Testing

* Write tests for new features
* Ensure all tests pass before submitting PR
* Include both unit tests and integration tests where appropriate

```bash
# Run tests
npm run test

# Run linting
npm run lint

# Build project
npm run build
```

## Project Structure

```
duoconnect/
├── src/
│   ├── components/     # React components
│   ├── hooks/          # Custom React hooks
│   ├── pages/          # Page components
│   ├── lib/            # Utility functions
│   └── integrations/   # Third-party integrations
├── supabase/
│   ├── migrations/     # Database migrations
│   └── functions/      # Edge functions
├── scripts/            # Utility scripts
└── docs/              # Documentation
```

## Questions?

Feel free to open an issue with the "question" label if you have any questions about contributing!

## Thank You!

Your contributions to open source, large or small, make projects like this possible. Thank you for taking the time to contribute.
