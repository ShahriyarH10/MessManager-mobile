/**
 * iOS 27 refuses to launch apps built with its SDK unless they use the UIScene life
 * cycle. Expo SDK 57 ships ExpoAppSceneDelegate for this, but its project template
 * doesn't use it yet, so this wires it up whenever ios/ is generated:
 *  - Info.plist names ExpoAppSceneDelegate as the scene delegate
 *  - AppDelegate hands over its React Native factory instead of creating the window
 *
 * Remove this once Expo's template adopts scenes. If the template changes in some other
 * way, prebuild fails here instead of producing an app that crashes at launch.
 */
const { withAppDelegate, withInfoPlist } = require('expo/config-plugins');

const PROVIDER = 'ExpoReactNativeFactoryProvider';
const CLASS = /class AppDelegate: ExpoAppDelegate \{/;
const WINDOW =
  /#if os\(iOS\) \|\| os\(tvOS\)\n\s*window = UIWindow\(frame: UIScreen\.main\.bounds\)\n\s*factory\.startReactNative\([^)]*\)\n#endif\n/;

function useSceneDelegate(source) {
  if (source.includes(PROVIDER)) return source; // already applied
  if (!CLASS.test(source) || !WINDOW.test(source)) {
    throw new Error(
      "withIosSceneLifecycle: AppDelegate.swift doesn't look as expected. " +
        "Check whether Expo's template now supports scenes; if so, remove this plugin.",
    );
  }
  return source
    .replace(CLASS, `class AppDelegate: ExpoAppDelegate, ${PROVIDER} {`)
    .replace(WINDOW, '    // ExpoAppSceneDelegate creates the window (see UIApplicationSceneManifest in Info.plist)\n');
}

module.exports = function withIosSceneLifecycle(config) {
  config = withInfoPlist(config, (c) => {
    c.modResults.UIApplicationSceneManifest = {
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [
          {
            UISceneConfigurationName: 'Default Configuration',
            UISceneDelegateClassName: 'EXExpoAppSceneDelegate',
          },
        ],
      },
    };
    return c;
  });
  return withAppDelegate(config, (c) => {
    c.modResults.contents = useSceneDelegate(c.modResults.contents);
    return c;
  });
};
