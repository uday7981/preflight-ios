import type { Context, Finding } from '../types.js';
import { defineRule, find, hasPlist, loc, plist, plistLoc, skip, truncate, type Patterns } from './helpers.js';

interface Permission {
  key: string;
  what: string;
  uses: Patterns;
  /** Some keys only matter together, e.g. Health needs both share and update. */
  alsoAccepts?: string[];
}

/**
 * Each privacy-sensitive capability, the Info.plist key iOS needs before it can be used, and how to spot
 * it in each framework's source and in a compiled app. Missing a key crashes the app the moment the API
 * is touched, and App Store Connect refuses the upload (ITMS-90683).
 */
export const PERMISSIONS: Permission[] = [
  {
    key: 'NSCameraUsageDescription',
    what: 'the camera',
    uses: {
      swift: /AVCaptureDevice|AVCaptureSession|sourceType\s*=\s*\.camera|DataScannerViewController|VNDocumentCameraViewController/,
      objc: /AVCaptureDevice|UIImagePickerControllerSourceTypeCamera/,
      js: /from ['"](expo-camera|react-native-vision-camera|react-native-camera|@capacitor\/camera|expo-barcode-scanner)['"]|launchCameraAsync|launchCamera\(/,
      dart: /package:(camera|mobile_scanner|qr_code_scanner)\/|ImageSource\.camera/,
      binary: /\bAVCaptureDevice\b/,
    },
  },
  {
    key: 'NSPhotoLibraryUsageDescription',
    what: 'the photo library',
    uses: {
      swift: /PHPhotoLibrary\.(requestAuthorization|authorizationStatus)|PHAsset\.fetch/,
      objc: /PHPhotoLibrary|PHAsset fetch|ALAssetsLibrary/,
      js: /from ['"](expo-media-library|@react-native-camera-roll\/camera-roll|react-native-image-crop-picker)['"]|requestMediaLibraryPermissionsAsync/,
      dart: /package:(image_picker|photo_manager|wechat_assets_picker)\//,
      binary: /\bPHPhotoLibrary\b/,
    },
  },
  {
    key: 'NSPhotoLibraryAddUsageDescription',
    what: 'saving to the photo library',
    alsoAccepts: ['NSPhotoLibraryUsageDescription'],
    uses: {
      swift: /UIImageWriteToSavedPhotosAlbum|PHAssetCreationRequest|PHAssetChangeRequest\.creationRequest/,
      objc: /UIImageWriteToSavedPhotosAlbum|PHAssetCreationRequest/,
      js: /saveToLibraryAsync|CameraRoll\.save|MediaLibrary\.createAssetAsync/,
      dart: /package:(gallery_saver|image_gallery_saver|gal)\//,
    },
  },
  {
    key: 'NSLocationWhenInUseUsageDescription',
    what: 'location',
    uses: {
      swift: /CLLocationManager|requestWhenInUseAuthorization|CLLocationUpdate\.liveUpdates/,
      objc: /CLLocationManager/,
      js: /from ['"](expo-location|@react-native-community\/geolocation|react-native-geolocation-service|@capacitor\/geolocation)['"]|showsUserLocation/,
      dart: /package:(geolocator|location|geocoding)\//,
      binary: /\bCLLocationManager\b/,
    },
  },
  {
    key: 'NSLocationAlwaysAndWhenInUseUsageDescription',
    what: 'location in the background',
    uses: {
      swift: /requestAlwaysAuthorization|allowsBackgroundLocationUpdates\s*=\s*true|startMonitoringSignificantLocationChanges/,
      objc: /requestAlwaysAuthorization|allowsBackgroundLocationUpdates/,
      js: /requestBackgroundPermissionsAsync|startLocationUpdatesAsync|startGeofencingAsync/,
      dart: /LocationPermission\.always|enableBackgroundMode\(/,
    },
  },
  {
    key: 'NSContactsUsageDescription',
    what: 'contacts',
    uses: {
      swift: /CNContactStore|CNContactPickerViewController\b(?!.*no)/,
      objc: /CNContactStore|ABAddressBook/,
      js: /from ['"](expo-contacts|react-native-contacts|@capacitor-community\/contacts)['"]/,
      dart: /package:(contacts_service|flutter_contacts|fast_contacts)\//,
      binary: /\bCNContactStore\b/,
    },
  },
  {
    key: 'NSMicrophoneUsageDescription',
    what: 'the microphone',
    uses: {
      swift: /AVAudioRecorder|requestRecordPermission|AVAudioApplication\.requestRecordPermission|installTap\(onBus/,
      objc: /AVAudioRecorder|requestRecordPermission/,
      js: /Audio\.Recording|useAudioRecorder|from ['"](react-native-audio-recorder-player|@react-native-voice\/voice|expo-speech-recognition)['"]/,
      dart: /package:(record|flutter_sound|speech_to_text|audio_waveforms)\//,
      binary: /\bAVAudioRecorder\b/,
    },
  },
  {
    key: 'NSCalendarsFullAccessUsageDescription',
    what: 'calendars',
    alsoAccepts: ['NSCalendarsUsageDescription', 'NSCalendarsWriteOnlyAccessUsageDescription'],
    uses: {
      swift: /EKEventStore\(\)|requestFullAccessToEvents|requestWriteOnlyAccessToEvents|requestAccess\(to:\s*\.event/,
      objc: /EKEventStore/,
      js: /from ['"](expo-calendar|react-native-calendar-events|@ebarooni\/capacitor-calendar)['"]/,
      dart: /package:(device_calendar|add_2_calendar)\//,
    },
  },
  {
    key: 'NSRemindersFullAccessUsageDescription',
    what: 'reminders',
    alsoAccepts: ['NSRemindersUsageDescription'],
    uses: { swift: /requestFullAccessToReminders|requestAccess\(to:\s*\.reminder/, js: /Calendar\.requestRemindersPermissionsAsync/ },
  },
  {
    key: 'NSBluetoothAlwaysUsageDescription',
    what: 'Bluetooth',
    uses: {
      swift: /CBCentralManager|CBPeripheralManager/,
      objc: /CBCentralManager|CBPeripheralManager/,
      js: /from ['"](react-native-ble-plx|react-native-ble-manager|@capacitor-community\/bluetooth-le)['"]/,
      dart: /package:(flutter_blue_plus|flutter_blue|flutter_reactive_ble)\//,
      binary: /\bCBCentralManager\b/,
    },
  },
  {
    key: 'NSFaceIDUsageDescription',
    what: 'Face ID',
    uses: {
      swift: /LAContext\(\)|evaluatePolicy\(\s*\.deviceOwnerAuthentication/,
      objc: /LAContext/,
      js: /from ['"](expo-local-authentication|react-native-biometrics|react-native-touch-id|@capgo\/capacitor-native-biometric)['"]|ACCESS_CONTROL\.BIOMETRY/,
      dart: /package:local_auth\//,
      binary: /\bLAContext\b/,
    },
  },
  {
    key: 'NSMotionUsageDescription',
    what: 'motion and fitness activity',
    uses: { swift: /CMMotionActivityManager|CMPedometer/, objc: /CMMotionActivityManager|CMPedometer/, js: /Pedometer\.|from ['"]react-native-motion-activity/, dart: /package:pedometer\// },
  },
  {
    key: 'NSSpeechRecognitionUsageDescription',
    what: 'speech recognition',
    uses: { swift: /SFSpeechRecognizer/, objc: /SFSpeechRecognizer/, js: /from ['"](@react-native-voice\/voice|expo-speech-recognition)['"]/, dart: /package:speech_to_text\//, binary: /\bSFSpeechRecognizer\b/ },
  },
  {
    key: 'NSHealthShareUsageDescription',
    what: 'Health data',
    uses: { swift: /HKHealthStore/, objc: /HKHealthStore/, js: /from ['"](react-native-health|@kingstinct\/react-native-healthkit)['"]/, dart: /package:health\//, binary: /\bHKHealthStore\b/ },
  },
  {
    key: 'NSUserTrackingUsageDescription',
    what: 'tracking (App Tracking Transparency)',
    uses: {
      swift: /ATTrackingManager\.requestTrackingAuthorization/,
      objc: /ATTrackingManager requestTrackingAuthorization/,
      js: /from ['"](expo-tracking-transparency|react-native-tracking-transparency)['"]/,
      dart: /package:app_tracking_transparency\//,
      binary: /\bATTrackingManager\b/,
    },
  },
  {
    key: 'NFCReaderUsageDescription',
    what: 'NFC',
    uses: { swift: /NFCNDEFReaderSession|NFCTagReaderSession/, js: /from ['"]react-native-nfc-manager['"]/, dart: /package:nfc_manager\// },
  },
  {
    key: 'NSLocalNetworkUsageDescription',
    what: 'the local network',
    uses: { swift: /NWBrowser|NetServiceBrowser|MCNearbyServiceBrowser/, objc: /NSNetServiceBrowser/, js: /from ['"](react-native-zeroconf|react-native-tcp-socket)['"]/, dart: /package:(multicast_dns|nsd|bonsoir)\// },
  },
  {
    key: 'NSAppleMusicUsageDescription',
    what: 'the media library',
    uses: { swift: /MPMediaLibrary|MPMediaQuery|MusicAuthorization/, objc: /MPMediaLibrary|MPMediaQuery/, dart: /package:on_audio_query\// },
  },
  {
    key: 'NSSiriUsageDescription',
    what: 'Siri',
    uses: { swift: /INPreferences\.requestSiriAuthorization/, objc: /INPreferences requestSiriAuthorization/ },
  },
  {
    key: 'NSHomeKitUsageDescription',
    what: 'HomeKit',
    uses: { swift: /HMHomeManager/, objc: /HMHomeManager/ },
  },
];

const ALL_KEYS = PERMISSIONS.flatMap((p) => [p.key, ...(p.alsoAccepts ?? [])]).concat([
  'NSLocationAlwaysUsageDescription',
  'NSHealthUpdateUsageDescription',
  'NSBluetoothPeripheralUsageDescription',
]);

export const permissionMissing = defineRule({
  id: 'permission-missing',
  title: 'Privacy-sensitive API used without a purpose string',
  category: 'permissions',
  severity: 'blocker',
  guideline: '5.1.1(ii) / ITMS-90683',
  why: 'iOS crashes the app the first time it touches the camera, location, contacts and so on if Info.plist has no purpose string for it, and App Store Connect rejects the upload.',
  fix: 'Add the Info.plist key with a specific sentence saying what the app uses it for, e.g. "Scan your receipts so you don\'t have to type them."',
  sources: ['project', 'ipa'],
  check(ctx) {
    if (!hasPlist(ctx)) return skip('No Info.plist found');
    const out: Omit<Finding, 'rule' | 'title' | 'guideline'>[] = [];
    for (const p of PERMISSIONS) {
      const has = [p.key, ...(p.alsoAccepts ?? [])].some((k) => typeof plist(ctx, k) === 'string' && (plist(ctx, k) as string).trim());
      if (has) continue;
      const m = find(ctx, p.uses);
      if (!m) continue;
      out.push({
        severity: 'blocker',
        message: `The app uses ${p.what} (\`${truncate(m.match, 50)}\`) but Info.plist has no ${p.key}.`,
        fix: `Add ${p.key} to Info.plist with a sentence explaining why the app needs ${p.what}.`,
        location: loc(m),
      });
    }
    return out;
  },
});

/** Purpose strings Apple's reviewers reject as too vague (5.1.1(ii)), plus template defaults. */
const VAGUE: [RegExp, string][] = [
  [/\$\(PRODUCT_NAME\)/, 'is a framework default ("Allow $(PRODUCT_NAME) to...")'],
  [/^(allow|this app (needs|requires|uses|would like)|we (need|require|use)|app (needs|requires)|requires? access|needs? access|access (to|is) (required|needed))\b.{0,40}$/i, 'only says the app wants access, not why'],
  [/^.{0,24}$/, 'is too short to explain why'],
  [/\b(for (app|application) functionality|to (work|function) properly|used by the app|for better experience|to improve (your|the) experience)\b/i, 'is generic'],
  [/\b(test|todo|tbd|lorem|fixme|xxx)\b/i, 'looks like a placeholder'],
];

export const permissionVague = defineRule({
  id: 'permission-vague',
  title: 'Purpose string is vague or a placeholder',
  category: 'permissions',
  severity: 'warning',
  guideline: '5.1.1(ii)',
  why: 'Reviewers read every permission prompt. "This app needs access to your camera" or a framework default gets rejected; Apple wants the specific reason and an example of how the data is used.',
  fix: 'Rewrite it as one specific sentence: what feature uses it and what the user gets, e.g. "Take a photo of your meter so we can log the reading."',
  sources: ['project', 'ipa'],
  check(ctx) {
    if (!hasPlist(ctx)) return skip('No Info.plist found');
    const out: Omit<Finding, 'rule' | 'title' | 'guideline'>[] = [];
    for (const key of ALL_KEYS) {
      const v = plist(ctx, key);
      if (typeof v !== 'string') continue;
      const s = v.trim();
      const bad = VAGUE.find(([re]) => re.test(s));
      if (!bad) continue;
      out.push({
        severity: bad[0].source.includes('PRODUCT_NAME') || !s ? 'blocker' : 'warning',
        message: `${key} "${truncate(s, 90)}" ${bad[1]}.`,
        location: plistLoc(ctx, key),
      });
    }
    const loc = plist(ctx, 'NSLocationTemporaryUsageDescriptionDictionary');
    if (loc && typeof loc === 'object') {
      for (const [k, v] of Object.entries(loc as Record<string, unknown>)) {
        if (typeof v === 'string' && /\$\(PRODUCT_NAME\)/.test(v))
          out.push({ severity: 'warning', message: `NSLocationTemporaryUsageDescriptionDictionary.${k} is a framework default ("${truncate(v, 70)}").`, location: plistLoc(ctx, 'NSLocationTemporaryUsageDescriptionDictionary') });
      }
    }
    return out;
  },
});

export const permissionUnused = defineRule({
  id: 'permission-unused',
  title: 'Purpose string for a capability the app never uses',
  category: 'permissions',
  severity: 'info',
  guideline: '5.1.1(ii)',
  why: 'Libraries and templates add purpose strings (Face ID, motion, "always" location) the app never uses. Reviewers sometimes ask why, and a vague one counts against you even if it never shows.',
  fix: 'Remove the key, or turn it off in the plugin config that adds it (e.g. Expo plugin options set to false).',
  sources: ['project'],
  check(ctx) {
    if (!ctx.source || !hasPlist(ctx)) return skip('Needs project source');
    const out: Omit<Finding, 'rule' | 'title' | 'guideline'>[] = [];
    for (const p of PERMISSIONS) {
      if (typeof plist(ctx, p.key) !== 'string') continue;
      const { binary: _b, ...srcOnly } = p.uses;
      if (find({ ...ctx, ipa: undefined }, srcOnly)) continue;
      out.push({ severity: 'info', message: `${p.key} is set, but no code in the project uses ${p.what}. (A dependency might; check before removing.)`, location: plistLoc(ctx, p.key) });
    }
    return out;
  },
});

export const permissionAlwaysLocation = defineRule({
  id: 'permission-background-location',
  title: 'Background ("Always") location needs a clear user benefit',
  category: 'permissions',
  severity: 'warning',
  guideline: '2.5.4 / 5.1.1',
  why: 'Apple rejects apps that ask for location "Always" or declare the location background mode unless a visible feature needs it (navigation, fitness tracking, geofenced reminders). Templates often add these keys by default.',
  fix: 'If the app only needs location while open, remove NSLocationAlwaysAndWhenInUseUsageDescription, NSLocationAlwaysUsageDescription and the "location" background mode. If it really needs it, explain the feature in the purpose string and in the App Review notes.',
  sources: ['project', 'ipa'],
  check(ctx) {
    if (!hasPlist(ctx)) return skip('No Info.plist found');
    const modes = (plist(ctx, 'UIBackgroundModes') as string[] | undefined) ?? [];
    const always = ['NSLocationAlwaysAndWhenInUseUsageDescription', 'NSLocationAlwaysUsageDescription'].filter((k) => typeof plist(ctx, k) === 'string');
    if (!always.length && !modes.includes('location')) return [];
    const used = find(ctx, PERMISSIONS.find((p) => p.key === 'NSLocationAlwaysAndWhenInUseUsageDescription')!.uses);
    if (used && modes.includes('location')) return [];
    return [
      {
        severity: 'warning',
        message: `${[...always, modes.includes('location') ? 'UIBackgroundModes: location' : ''].filter(Boolean).join(', ')} declared${used ? '' : ', but no code asks for background location'}.`,
        location: plistLoc(ctx, always[0] ?? 'UIBackgroundModes'),
      },
    ];
  },
});

const MODE_EVIDENCE: Record<string, Patterns> = {
  audio: { swift: /AVAudioPlayer|AVPlayer|AVAudioEngine|AVAudioSession/, objc: /AVAudioPlayer|AVPlayer/, js: /expo-av|expo-audio|react-native-track-player|react-native-video|react-native-sound/, dart: /package:(just_audio|audioplayers|audio_service|video_player)\//, binary: /\bAVAudioSession\b/ },
  voip: { swift: /PKPushRegistry|CXProvider/, objc: /PKPushRegistry|CXProvider/, js: /react-native-callkeep|react-native-voip-push-notification/, dart: /package:(flutter_callkit_incoming|callkeep)\//, binary: /\bPKPushRegistry\b/ },
  'bluetooth-central': { swift: /CBCentralManager/, objc: /CBCentralManager/, js: /react-native-ble/, dart: /flutter_blue|reactive_ble/ },
  'external-accessory': { swift: /EAAccessoryManager/, objc: /EAAccessoryManager/ },
};

export const backgroundModes = defineRule({
  id: 'background-mode-unjustified',
  title: 'Background mode declared without the feature that needs it',
  category: 'permissions',
  severity: 'warning',
  guideline: '2.5.4',
  why: 'Apps may only use background modes for their intended purpose: audio for playback, VoIP for calls, and so on. Declaring one the app doesn\'t visibly use is a common rejection.',
  fix: 'Remove unused entries from UIBackgroundModes, or explain the feature in the App Review notes.',
  sources: ['project', 'ipa'],
  check(ctx) {
    const modes = (plist(ctx, 'UIBackgroundModes') as string[] | undefined) ?? [];
    if (!modes.length) return [];
    return modes
      .filter((m) => MODE_EVIDENCE[m] && !find(ctx, MODE_EVIDENCE[m]))
      .map((m) => ({ severity: 'warning' as const, message: `UIBackgroundModes includes "${m}" but nothing in the app uses it.`, location: plistLoc(ctx, 'UIBackgroundModes') }));
  },
});

export const permissionRules = [permissionMissing, permissionVague, permissionUnused, permissionAlwaysLocation, backgroundModes];

export type { Context };
