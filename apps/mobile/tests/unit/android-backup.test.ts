// The session token and the device database stay off cloud backups and device-to-device transfers (T187,
// launch-decisions.md decision 6). Android copies an app's private folder into backups unless the manifest says
// not to, and from Android 12 transfers follow separate rules.
import { describe, expect, test } from 'vitest'
import manifest from '../../src-tauri/gen/android/app/src/main/AndroidManifest.xml?raw'
import rules from '../../src-tauri/gen/android/app/src/main/res/xml/data_extraction_rules.xml?raw'

const application = manifest.match(/<application[\s\S]*?>/)?.[0] ?? ''

describe('Android backups', () => {
  test('are turned off for the app (Android 11 and earlier)', () => {
    expect(application).toMatch(/android:allowBackup="false"/)
  })

  test('point Android 12 and later at rules that exclude everything', () => {
    expect(application).toMatch(/android:dataExtractionRules="@xml\/data_extraction_rules"/)
    for (const section of ['cloud-backup', 'device-transfer']) {
      const block = rules.match(new RegExp(`<${section}>([\\s\\S]*?)</${section}>`))?.[1] ?? ''
      for (const domain of ['root', 'file', 'database', 'sharedpref', 'external'])
        expect(block, `${section} ${domain}`).toMatch(
          new RegExp(`<exclude domain="${domain}" path="\\."`),
        )
    }
  })
})
