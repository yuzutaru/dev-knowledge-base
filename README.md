# Dev Knowledge Base 🚀

A centralized, multi-platform development knowledge base showcasing architectural patterns, configurations, and specialized integrations across Web, iOS, Android, Backend, and AI setups. 

This repository serves as a personal reference and boilerplate sandbox for building scalable applications using modern tech stacks.

---

## 🛠️ Tech Stack & Ecosystem

This repository contains implementation patterns for:
*   **Web Development**: React, TypeScript, Vite, TailwindCSS.
*   **Mobile Development**: 
    *   **iOS**: Swift, SwiftUI, Swift Package Manager (SPM).
    *   **Android**: Kotlin, Jetpack Compose, Gradle (KTS).
*   **Backend & Database**: PostgreSQL, Supabase, Row-Level Security (RLS) policies.
*   **AI Integrations**: Gemini API workflows, prompt configurations, and Agentic rules.

---

## 📂 Repository Structure

```text
├── .ai/                       # Agentic prompts, architecture guides, and coding guidelines
├── .agents/                   # Custom IDE rules and system instructions
├── .claude/                   # IDE-specific agent configuration
├── apps/
│   ├── web/                   # Web-app configurations and entry points
│   ├── ios/                   # Native iOS Swift modules and dashboard controllers
│   └── android/               # Native Android Kotlin components and UI tests
├── backend/
│   └── supabase/              # Database schemas, migrations, and RLS security setups
└── scripts/                   # Shared developer scripts and utility automation
```

---

## ✨ Featured Showcases

### 🤖 Gemini API & Agentic Configurations
*   **AI Instructions (`.ai/`, `.agents/`)**: Customized, project-level instructions for AI assistants to maintain code quality, styling conventions, and architectural rules.
*   **Gemini Integrations**: Patterns demonstrating how to integrate Google Gemini AI models for image processing and context analysis.

### 📸 Photomatching & Media Workflows
*   **Cross-Platform Upload Sessions**: Patterns for handling concurrent file uploads, media schemas, and asynchronous workflows across iOS (`Swift`), Android (`Kotlin`), and React (`TypeScript`).
*   **Supabase PostgreSQL Security**: Row-Level Security (RLS) schemas ensuring secure access policies for media assets.

---

## 🚀 How to Use

This repository is designed to be a developer's blueprint. Feel free to copy, modify, and reference:
1.  **Boilerplate Setups**: Check out the `.gradle.kts`, `Podfile`, and `tsconfig.json` files for standard setups.
2.  **Generic Hooks/Utilities**: Navigate to the platform directories (`apps/`) for code snippets handling permissions, authentication routing, and API calls.