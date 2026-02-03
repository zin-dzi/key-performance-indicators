# Quarterly Performance Tracker

A lightweight performance management system for quarterly goals, weighted subtasks, and financial targets. HR managers can create and lock quarterly plans, while individuals update progress and financial actuals throughout the quarter.

## Features
- Quarterly goals with weighted subtasks and automatic completion percentages.
- Quarter locking to prevent goal/target edits once the quarter starts.
- Financial tracker for unit targets and actuals.
- Role-based access enforced via a simple header (`X-User-Id`).

## Getting Started

### 1. Configure environment
```bash
cp .env.example .env
```

### 2. Run the app
```bash
npm start
```

Visit `http://localhost:3000` in your browser.

## Usage
- Select a user and quarter in the **Session Context** section.
- HR managers (role `hr`) can create quarters, goals, subtasks, and financial targets.
- Lock the quarter to prevent changes to goals/targets; only progress and actuals can be updated.

Sample users are seeded on first run:
- Avery HR (hr)
- Jordan Lee (employee)
- Taylor Kim (employee)

## API Notes
The frontend sends `X-User-Id` to identify the acting user. You can mimic this in external tools if needed.
