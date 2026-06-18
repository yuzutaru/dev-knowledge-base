# PhotographerOnboardingApi

All URIs are relative to *https://local.supabase.co/functions/v1*

| Method | HTTP request | Description |
| ------------- | ------------- | ------------- |
| [**stripeOnboard**](PhotographerOnboardingApi.md#stripeOnboard) | **POST** /functions/v1/stripe-onboard | Start Stripe Express Connect onboarding |
| [**stripeOnboardStatus**](PhotographerOnboardingApi.md#stripeOnboardStatus) | **POST** /functions/v1/stripe-onboard-status | Poll Stripe onboarding status |
| [**xenditOnboard**](PhotographerOnboardingApi.md#xenditOnboard) | **POST** /functions/v1/xendit-onboard | Register Xendit disbursement account |
| [**xenditOnboardStatus**](PhotographerOnboardingApi.md#xenditOnboardStatus) | **POST** /functions/v1/xendit-onboard-status | Get Xendit onboarding status |


<a id="stripeOnboard"></a>
# **stripeOnboard**
> StripeOnboardResponse stripeOnboard()

Start Stripe Express Connect onboarding

### Example
```kotlin
// Import classes:
//import org.openapitools.client.infrastructure.*
//import org.openapitools.client.models.*

val apiInstance = PhotographerOnboardingApi()
try {
    val result : StripeOnboardResponse = apiInstance.stripeOnboard()
    println(result)
} catch (e: ClientException) {
    println("4xx response calling PhotographerOnboardingApi#stripeOnboard")
    e.printStackTrace()
} catch (e: ServerException) {
    println("5xx response calling PhotographerOnboardingApi#stripeOnboard")
    e.printStackTrace()
}
```

### Parameters
This endpoint does not need any parameter.

### Return type

[**StripeOnboardResponse**](StripeOnboardResponse.md)

### Authorization


Configure BearerAuth:
    ApiClient.accessToken = ""

### HTTP request headers

 - **Content-Type**: Not defined
 - **Accept**: application/json

<a id="stripeOnboardStatus"></a>
# **stripeOnboardStatus**
> StripeOnboardStatusResponse stripeOnboardStatus()

Poll Stripe onboarding status

### Example
```kotlin
// Import classes:
//import org.openapitools.client.infrastructure.*
//import org.openapitools.client.models.*

val apiInstance = PhotographerOnboardingApi()
try {
    val result : StripeOnboardStatusResponse = apiInstance.stripeOnboardStatus()
    println(result)
} catch (e: ClientException) {
    println("4xx response calling PhotographerOnboardingApi#stripeOnboardStatus")
    e.printStackTrace()
} catch (e: ServerException) {
    println("5xx response calling PhotographerOnboardingApi#stripeOnboardStatus")
    e.printStackTrace()
}
```

### Parameters
This endpoint does not need any parameter.

### Return type

[**StripeOnboardStatusResponse**](StripeOnboardStatusResponse.md)

### Authorization


Configure BearerAuth:
    ApiClient.accessToken = ""

### HTTP request headers

 - **Content-Type**: Not defined
 - **Accept**: application/json

<a id="xenditOnboard"></a>
# **xenditOnboard**
> XenditOnboardResponse xenditOnboard(xenditOnboardRequest)

Register Xendit disbursement account

### Example
```kotlin
// Import classes:
//import org.openapitools.client.infrastructure.*
//import org.openapitools.client.models.*

val apiInstance = PhotographerOnboardingApi()
val xenditOnboardRequest : XenditOnboardRequest =  // XenditOnboardRequest | 
try {
    val result : XenditOnboardResponse = apiInstance.xenditOnboard(xenditOnboardRequest)
    println(result)
} catch (e: ClientException) {
    println("4xx response calling PhotographerOnboardingApi#xenditOnboard")
    e.printStackTrace()
} catch (e: ServerException) {
    println("5xx response calling PhotographerOnboardingApi#xenditOnboard")
    e.printStackTrace()
}
```

### Parameters
| Name | Type | Description  | Notes |
| ------------- | ------------- | ------------- | ------------- |
| **xenditOnboardRequest** | [**XenditOnboardRequest**](XenditOnboardRequest.md)|  | |

### Return type

[**XenditOnboardResponse**](XenditOnboardResponse.md)

### Authorization


Configure BearerAuth:
    ApiClient.accessToken = ""

### HTTP request headers

 - **Content-Type**: application/json
 - **Accept**: application/json

<a id="xenditOnboardStatus"></a>
# **xenditOnboardStatus**
> XenditOnboardStatusResponse xenditOnboardStatus()

Get Xendit onboarding status

### Example
```kotlin
// Import classes:
//import org.openapitools.client.infrastructure.*
//import org.openapitools.client.models.*

val apiInstance = PhotographerOnboardingApi()
try {
    val result : XenditOnboardStatusResponse = apiInstance.xenditOnboardStatus()
    println(result)
} catch (e: ClientException) {
    println("4xx response calling PhotographerOnboardingApi#xenditOnboardStatus")
    e.printStackTrace()
} catch (e: ServerException) {
    println("5xx response calling PhotographerOnboardingApi#xenditOnboardStatus")
    e.printStackTrace()
}
```

### Parameters
This endpoint does not need any parameter.

### Return type

[**XenditOnboardStatusResponse**](XenditOnboardStatusResponse.md)

### Authorization


Configure BearerAuth:
    ApiClient.accessToken = ""

### HTTP request headers

 - **Content-Type**: Not defined
 - **Accept**: application/json

