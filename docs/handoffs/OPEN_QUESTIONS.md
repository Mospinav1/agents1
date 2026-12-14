# Open Questions

## For the owner
The owner said "go ahead and make the web app and deploy it using Netlify" without answering the
questions below. The conductor adopted these **defaults for the first release**. The owner can
revise any of them later.

1. **Target runner:** both beginners and people training for a race. Onboarding asks for experience
   level and an optional race goal.
2. **Units:** kilometres by default, with a km/mi switch in settings (and on onboarding).
3. **Platform:** an installable web app (PWA), mobile-first. No native app.
4. **Imports:** manual logging only in v1. GPX/FIT and Strava are deferred to phase 5.
5. **Audience/business:** free and personal to start. **Local-first: data is stored only in the
   browser on the runner's device (IndexedDB/localStorage), with no accounts and no server.**
   This keeps health data off any server, makes export and delete trivial, and allows a pure
   static deploy on Netlify. Cloud sync and accounts (Supabase) are deferred to a later phase.

## Between agents
_(none yet)_
