/** Shield Configuration extension — the branded "it's time to pray" screen. */
module.exports = {
  type: "shield-config",
  name: "SalahShieldConfig",
  entitlements: {
    "com.apple.security.application-groups": [
      "group.com.flicktek.muslimpromax",
    ],
    "com.apple.developer.family-controls": true,
  },
  deploymentTarget: "16.4",
  frameworks: ["ManagedSettings", "ManagedSettingsUI", "FamilyControls"],
};
