import {registerRootComponent} from 'expo'
import App from './App'
registerRootComponent(App)
if(process.env.EXPO_PUBLIC_IOS_SMOKE==='1'){
  setTimeout(()=>require('./verify-ios').verifyIOS(),1200)
}
