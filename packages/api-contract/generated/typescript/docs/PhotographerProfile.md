
# PhotographerProfile


## Properties

Name | Type
------------ | -------------
`id` | string
`fullName` | string
`email` | string
`currency` | string
`createdAt` | Date
`userName` | string
`phone` | string
`payoutProvider` | string
`chargesEnabled` | boolean
`payoutsEnabled` | boolean
`onboardedAt` | Date
`stripeAccountId` | string
`xenditUserId` | string
`xenditDisbursementChannelCode` | string
`xenditDisbursementAccountNumber` | string
`xenditDisbursementAccountHolder` | string
`isPayablePhotographer` | boolean
`payoutState` | [PayoutState](PayoutState.md)

## Example

```typescript
import type { PhotographerProfile } from ''

// TODO: Update the object below with actual values
const example = {
  "id": null,
  "fullName": null,
  "email": null,
  "currency": null,
  "createdAt": null,
  "userName": null,
  "phone": null,
  "payoutProvider": null,
  "chargesEnabled": null,
  "payoutsEnabled": null,
  "onboardedAt": null,
  "stripeAccountId": null,
  "xenditUserId": null,
  "xenditDisbursementChannelCode": null,
  "xenditDisbursementAccountNumber": null,
  "xenditDisbursementAccountHolder": null,
  "isPayablePhotographer": null,
  "payoutState": null,
} satisfies PhotographerProfile

console.log(example)

// Convert the instance to a JSON string
const exampleJSON: string = JSON.stringify(example)
console.log(exampleJSON)

// Parse the JSON string back to an object
const exampleParsed = JSON.parse(exampleJSON) as PhotographerProfile
console.log(exampleParsed)
```

[[Back to top]](#) [[Back to API list]](../README.md#api-endpoints) [[Back to Model list]](../README.md#models) [[Back to README]](../README.md)


