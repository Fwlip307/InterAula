import type {InterestPreferences} from '../types/recommendations';

export function needsInterestWelcome(preferences:InterestPreferences):boolean {
 return preferences.revision===0&&preferences.personalization_enabled&&
  !preferences.interest.length&&!preferences.learn.length&&!preferences.teach.length;
}
export const interestWelcomeKey=(userId:string)=>'ia_interest_welcome_later:'+userId;
