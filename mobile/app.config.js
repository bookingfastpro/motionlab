// Le simulateur a son propre conteneur. Seul le workflow signé utilise la fiche existante.
module.exports = ({config}) => {
  if (process.env.MOTIONLAB_TESTFLIGHT !== '1') return config
  const buildNumber = process.env.MOTIONLAB_BUILD
  if (!/^[1-9]\d*$/.test(buildNumber || '')) throw Error('Numéro de build TestFlight absent')
  return {
    ...config, name: 'MotionLab', version: '1.1.0',
    ios: {
      ...config.ios, bundleIdentifier: 'com.motionlab.editor', buildNumber,
      infoPlist: {...config.ios?.infoPlist, CFBundleDevelopmentRegion: 'fr', ITSAppUsesNonExemptEncryption: false}
    }
  }
}
