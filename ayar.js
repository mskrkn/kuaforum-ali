// Supabase > Settings > API Keys ekranındaki bilgiler.
// URL ve "publishable" anahtar herkese açık olabilir. "secret" anahtarı buraya ASLA yazmayın.
window.AYAR = {
  url: "https://povbhowiafsmxitfaphd.supabase.co", // örnek: https://abcdefgh.supabase.co
  anahtar: "sb_publishable_tutrh-Fc1_vkcrS-xo4Y9w_F2S4rZyQ", // örnek: sb_publishable_...
  turnstile: "0x4AAAAAAHMm1xb61KMXG9d6", // Cloudflare Turnstile "Site Key", örnek: 0x4AAA... ("Secret Key" buraya YAZILMAZ)
  tekIsletme: true, // true: yalnızca Kuaförüm Ali görünür (başvuru/hesap açma gizlenir). Çoklu işletme için false yapın.
  vapidPublic: "BBDSUwgUSkTMFlEMwM5i2d_nvbhIXTexYYimetMkCKg-8kj7RIca1GHe0cMCxo3oY0c1UV5FGr8Bsf9KZS4DeHI", // Web Push PUBLIC key (herkese açık olabilir; PRIVATE key buraya ASLA yazılmaz)
};
