# Remix of Staggerly Platform Setup

chalo pehle site setup karo

(Attached: the Staggerly code zip "latest-staggerly-project-2-50-pm-main.zip" and the "STAGGERLY MASTER PROMPT & PROJECT CONTINUATION INSTRUCTION" document with the project's rules and roadmap.)

bhai abhi only project hai koi backend or supabase nhi hai ok

First build agreed: import the code from the zip and restore the backend on Lovable Cloud: all tables, wallet_apply, refund_task_unsent, refund_run_remains, claim_due_runs, has_role, admin_set_access, RLS, first-signup admin role, and the minute-by-minute scheduler cron calling /api/public/scheduler/tick, and make sure the app runs without errors. Then the SMM Raja API key gets entered through the secure secrets form so services can sync. The Multi-Service Pool and the Apify BYOK / Integrations work come in later builds, not this one.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://staggerely.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/be122177-51ad-4761-9c12-64c491be7062).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
