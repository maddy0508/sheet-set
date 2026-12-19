import {defineConfig} from '@playwright/test'
export default defineConfig({
 testDir:'./tests-trial',outputDir:'test-results-trial',workers:1,timeout:150000,
 use:{screenshot:'only-on-failure',actionTimeout:12000,navigationTimeout:15000,baseURL:'http://127.0.0.1:4175',launchOptions:{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}},
 webServer:{command:'npm run preview -- --host 127.0.0.1 --port 4175 --strictPort',url:'http://127.0.0.1:4175'}
})
