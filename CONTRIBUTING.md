# Contributing to LearnMax LMS

Thank you for your interest in contributing to **LearnMax LMS**, maintained by **Nikul Kumar**.

## How to Contribute

1. Fork this repository.
2. Create a feature branch (`git checkout -b feat/your-change`).
3. Make your changes and follow the existing MVC + Service architecture.
4. Run the relevant checks before opening a pull request:
   - Backend: `cd backend && npm test`
   - Frontend: `cd frontend && npm run lint && npm test && npm run build`
5. Commit with clear messages and open a Pull Request.

## Guidelines

- Never commit `.env` files, real credentials, or runtime uploads.
- Keep pull requests focused and include tests for new behavior or bug fixes.
- Update relevant documentation under `docs/` when changing APIs or configuration.

## Reporting Issues

Open a GitHub issue with clear steps to reproduce, expected vs. actual behavior, and relevant logs (with any secrets redacted).
