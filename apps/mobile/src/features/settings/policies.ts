// The Privacy Policy and the Terms and Conditions (FR-076a). They are bundled with the app, so they open with
// no network. Both are drafts written from what the app does, and need a review before launch.

export interface PolicySection {
  heading: string
  paragraphs: string[]
}

export interface Policy {
  title: string
  /** The date the text last changed, as shown at the top of the page. */
  updated: string
  sections: PolicySection[]
}

const privacy: Policy = {
  title: 'Privacy Policy',
  updated: 'December 29, 2026',
  sections: [
    {
      heading: 'What this covers',
      paragraphs: [
        'This policy explains what Poopal, the poop tracker and toilet finder, keeps about you, where it keeps it, who can see it, and how to remove it.',
      ],
    },
    {
      heading: 'What stays on your device',
      paragraphs: [
        'While you are signed out, each entry you log (its date and time, and whether it was at home, at an unpinned location, or at a toilet on the map) is stored only in a database on your device. So is your dark mode choice.',
        'When you sign in, the entries made on that device are added to your account. When you sign out, your account’s entries are removed from the device, and only the entries you made while signed out stay.',
      ],
    },
    {
      heading: 'What your account keeps',
      paragraphs: [
        'Your email address, your password (stored by the sign-in system in a form that cannot be read back), your display name, first name, last name, gender, and birthdate, and the time you agreed to this policy and the Terms and Conditions.',
        'Your entries, so they appear on every device where you sign in, and one record for each day you open the app while signed in, which only feeds the overall counts of active users.',
        'Your gender and birthdate can be changed once every 60 days, so the app also keeps when you last changed each of them.',
      ],
    },
    {
      heading: 'Toilets you suggest',
      paragraphs: [
        'A suggestion keeps its pin, a place name looked up from that pin, the details you entered, any photos you added, and that it came from your account.',
        'While a suggestion waits for review, anyone using the app can see it, its details, its photos, and its vote count, but never your name. Once approved it is on the map for everyone. A disapproved suggestion is visible only to you and to the admins.',
      ],
    },
    {
      heading: 'Votes',
      paragraphs: [
        'Your upvote or downvote on a suggestion is stored with your account so you can change it. Other people see only the total count, never who voted or how.',
      ],
    },
    {
      heading: 'Your location and searches',
      paragraphs: [
        'With your permission, the app uses your device’s position to center the map and to list the toilets nearest to you. The position sent to find nearby toilets is used for that one answer and is not stored.',
        'Place searches are sent to a geocoding service to find the place, and the map pictures come from OpenFreeMap. Neither receives your account details.',
      ],
    },
    {
      heading: 'Photos',
      paragraphs: [
        'Photos you add to a suggestion are stored in the app’s private file storage. The app shows them through links that stop working after an hour.',
      ],
    },
    {
      heading: 'What admins see',
      paragraphs: [
        'Admins review suggestions. Their dashboard shows only totals, such as how many people signed up or were active on a day, and never one person’s activity or details.',
      ],
    },
    {
      heading: 'Deleting your account',
      paragraphs: [
        'You can delete your account in Account Settings, under Security. It permanently removes your entries, your votes, your daily activity records, and your personal details, and signs you out.',
        'Toilets you suggested stay in the app, with no name attached, so the map keeps working for everyone. Their photos stay with them.',
      ],
    },
    {
      heading: 'Changes',
      paragraphs: [
        'When this policy changes, the date at the top changes too. This text is a draft and will be reviewed before the app launches.',
      ],
    },
  ],
}

const terms: Policy = {
  title: 'Terms and Conditions',
  updated: 'December 29, 2026',
  sections: [
    {
      heading: 'Agreeing to these terms',
      paragraphs: [
        'By creating an account you agree to these terms and to the Privacy Policy. You can use the tracker without an account, and these terms apply to that use too.',
      ],
    },
    {
      heading: 'Who can use Poopal',
      paragraphs: ['You must be at least 13 years old to create an account.'],
    },
    {
      heading: 'Your account',
      paragraphs: [
        'Keep your password to yourself, and give your real name, gender, and birthdate. Your gender and birthdate can be changed in Personal Info once every 60 days.',
      ],
    },
    {
      heading: 'Suggesting toilets',
      paragraphs: [
        'Suggest only real toilets that people can use, and do not put anyone’s personal details or pictures of people in a suggestion or its photos.',
        'You can have up to 5 suggestions waiting for review at once. An admin approves or disapproves each one. Decisions are final and come with no reason. You can always make a new suggestion.',
      ],
    },
    {
      heading: 'Votes',
      paragraphs: [
        'You can upvote or downvote each suggestion waiting for review once, and change or take back your vote until it is decided. A new suggestion starts with its maker’s upvote. Votes help admins decide, but never approve or disapprove anything by themselves.',
      ],
    },
    {
      heading: 'What you share',
      paragraphs: [
        'You let Poopal show the suggestions, details, and photos you add to everyone who uses the app. They stay after you delete your account, with no name attached.',
      ],
    },
    {
      heading: 'No promises about toilets',
      paragraphs: [
        'Toilet details come from other users. A toilet on the map may be closed, moved, or not as described, so use your own judgment.',
        'The tracker is for your own reference and is not medical advice. See a doctor about any health concern.',
      ],
    },
    {
      heading: 'Ending your use',
      paragraphs: [
        'You can delete your account at any time. Suggestions or accounts that break these terms may be removed.',
      ],
    },
    {
      heading: 'Changes',
      paragraphs: [
        'When these terms change, the date at the top changes too. This text is a draft and will be reviewed before the app launches.',
      ],
    },
  ],
}

export const POLICIES = { privacy, terms } as const
export type PolicyKey = keyof typeof POLICIES
