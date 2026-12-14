Pod::Spec.new do |s|
  s.name = 'MotionEngine'
  s.version = '1.0.0'
  s.summary = 'MotionLab AVFoundation'
  s.author = 'MotionLab'
  s.homepage = 'https://github.com/bookingfastpro/motionlab'
  s.license = 'Proprietary'
  s.source = { :git => s.homepage + '.git' }
  s.platform = :ios, '16.4'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift'
  s.swift_version = '5.9'
end
