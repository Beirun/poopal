import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

/**
 * Whether the floating tab bar is out of the way. Several screens may ask to hide it, such as the add flow,
 * and it comes back only when every one of them has let go, so one screen cannot show it over another.
 */
export const useChrome = defineStore('chrome', () => {
  const hiders = ref<string[]>([])
  const tabBarHidden = computed(() => hiders.value.length > 0)

  const hideTabBar = (who: string) => {
    if (!hiders.value.includes(who)) hiders.value = [...hiders.value, who]
  }
  const showTabBar = (who: string) => {
    hiders.value = hiders.value.filter((name) => name !== who)
  }

  return { tabBarHidden, hideTabBar, showTabBar }
})
