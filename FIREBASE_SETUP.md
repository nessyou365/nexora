# NEXORA Firebase setup

## Firebase project

1. Create a Firebase project and register a Web app.
2. Enable **Authentication → Email/Password**.
3. Create a **Cloud Firestore** database and a **Storage** bucket.
4. Copy `.env.example` to `.env.local` and fill in the Web app config values. These are client configuration values; never put a Firebase service account or private key in Vite variables.
5. Deploy the checked-in security rules with `firebase deploy --only firestore:rules,storage` after installing and signing into the Firebase CLI, or paste `firestore.rules` and `storage.rules` into their Firebase console editors.
6. Add the deployed website domain to Firebase Authentication authorized domains.
7. Restart Vite after editing `.env.local`.

NEXORA uses Firebase Authentication, Cloud Firestore, and Firebase Storage. With no `VITE_FIREBASE_*` configuration the app uses its browser-local demo data layer.

## Firestore collections

The app creates `profiles`, `posts`, `comments`, `post_likes`, `post_poll_votes`, `bookmarks`, `follows`, `clubs`, `club_members`, `events`, `event_attendees`, `ideas`, `idea_votes`, `idea_comments`, `notifications`, `conversations`, `conversation_members`, `messages`, `user_challenges`, `user_achievements`, `challenges`, `achievements`, `game_scores`, and `marketplace_items` collections as needed. Profiles use the Firebase Auth UID as the document ID. Private conversation members and message reads are scoped by membership rules.

The club catalog, event examples, and challenge descriptions shown in the UI include demo content. New club proposals, events, ideas, posts, likes, comments, follows, attendance, challenge completion, scores, and messages are written to Firestore when Firebase is configured. Uploaded photos go to the `avatars` or `post-media` Storage folders under the signed-in user's UID.

## Local demo reset

On the next app load, NEXORA clears old browser-local demo records once and returns section interactions to their initial state. The local profile and theme are preserved. This reset does not delete Firebase documents.


## Club admin access

Do not publish a shared admin password in frontend code. Create the intended club lead as a normal Firebase Authentication user so they choose their own password. In Firestore, assign their UID an admin membership document at `club_members/club_members_<clubId>_<uid>` with `club_id`, `user_id`, and `role: "admin"`. The app's security rules prevent regular members from granting themselves admin access; use the Firebase Console or a trusted server environment for the initial assignment. The club admin can then moderate club opinion posts.
