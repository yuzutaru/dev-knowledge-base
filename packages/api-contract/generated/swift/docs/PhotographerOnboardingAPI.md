# PhotographerOnboardingAPI

All URIs are relative to *https://local.supabase.co/functions/v1*

Method | HTTP request | Description
------------- | ------------- | -------------
[**stripeOnboard**](PhotographerOnboardingAPI.md#stripeonboard) | **POST** /functions/v1/stripe-onboard | Start Stripe Express Connect onboarding
[**stripeOnboardStatus**](PhotographerOnboardingAPI.md#stripeonboardstatus) | **POST** /functions/v1/stripe-onboard-status | Poll Stripe onboarding status
[**xenditOnboard**](PhotographerOnboardingAPI.md#xenditonboard) | **POST** /functions/v1/xendit-onboard | Register Xendit disbursement account
[**xenditOnboardStatus**](PhotographerOnboardingAPI.md#xenditonboardstatus) | **POST** /functions/v1/xendit-onboard-status | Get Xendit onboarding status


# **stripeOnboard**
```swift
    open class func stripeOnboard(completion: @escaping (_ data: StripeOnboardResponse?, _ error: Error?) -> Void)
```

Start Stripe Express Connect onboarding

### Example
```swift
// The following code samples are still beta. For any issue, please report via http://github.com/OpenAPITools/openapi-generator/issues/new
import OpenAPIClient


// Start Stripe Express Connect onboarding
PhotographerOnboardingAPI.stripeOnboard() { (response, error) in
    guard error == nil else {
        print(error)
        return
    }

    if (response) {
        dump(response)
    }
}
```

### Parameters
This endpoint does not need any parameter.

### Return type

[**StripeOnboardResponse**](StripeOnboardResponse.md)

### Authorization

[BearerAuth](../README.md#BearerAuth)

### HTTP request headers

 - **Content-Type**: Not defined
 - **Accept**: application/json

[[Back to top]](#) [[Back to API list]](../README.md#documentation-for-api-endpoints) [[Back to Model list]](../README.md#documentation-for-models) [[Back to README]](../README.md)

# **stripeOnboardStatus**
```swift
    open class func stripeOnboardStatus(completion: @escaping (_ data: StripeOnboardStatusResponse?, _ error: Error?) -> Void)
```

Poll Stripe onboarding status

### Example
```swift
// The following code samples are still beta. For any issue, please report via http://github.com/OpenAPITools/openapi-generator/issues/new
import OpenAPIClient


// Poll Stripe onboarding status
PhotographerOnboardingAPI.stripeOnboardStatus() { (response, error) in
    guard error == nil else {
        print(error)
        return
    }

    if (response) {
        dump(response)
    }
}
```

### Parameters
This endpoint does not need any parameter.

### Return type

[**StripeOnboardStatusResponse**](StripeOnboardStatusResponse.md)

### Authorization

[BearerAuth](../README.md#BearerAuth)

### HTTP request headers

 - **Content-Type**: Not defined
 - **Accept**: application/json

[[Back to top]](#) [[Back to API list]](../README.md#documentation-for-api-endpoints) [[Back to Model list]](../README.md#documentation-for-models) [[Back to README]](../README.md)

# **xenditOnboard**
```swift
    open class func xenditOnboard(xenditOnboardRequest: XenditOnboardRequest, completion: @escaping (_ data: XenditOnboardResponse?, _ error: Error?) -> Void)
```

Register Xendit disbursement account

### Example
```swift
// The following code samples are still beta. For any issue, please report via http://github.com/OpenAPITools/openapi-generator/issues/new
import OpenAPIClient

let xenditOnboardRequest = XenditOnboardRequest(channelCode: "channelCode_example", accountNumber: "accountNumber_example", accountHolderName: "accountHolderName_example") // XenditOnboardRequest | 

// Register Xendit disbursement account
PhotographerOnboardingAPI.xenditOnboard(xenditOnboardRequest: xenditOnboardRequest) { (response, error) in
    guard error == nil else {
        print(error)
        return
    }

    if (response) {
        dump(response)
    }
}
```

### Parameters

Name | Type | Description  | Notes
------------- | ------------- | ------------- | -------------
 **xenditOnboardRequest** | [**XenditOnboardRequest**](XenditOnboardRequest.md) |  | 

### Return type

[**XenditOnboardResponse**](XenditOnboardResponse.md)

### Authorization

[BearerAuth](../README.md#BearerAuth)

### HTTP request headers

 - **Content-Type**: application/json
 - **Accept**: application/json

[[Back to top]](#) [[Back to API list]](../README.md#documentation-for-api-endpoints) [[Back to Model list]](../README.md#documentation-for-models) [[Back to README]](../README.md)

# **xenditOnboardStatus**
```swift
    open class func xenditOnboardStatus(completion: @escaping (_ data: XenditOnboardStatusResponse?, _ error: Error?) -> Void)
```

Get Xendit onboarding status

### Example
```swift
// The following code samples are still beta. For any issue, please report via http://github.com/OpenAPITools/openapi-generator/issues/new
import OpenAPIClient


// Get Xendit onboarding status
PhotographerOnboardingAPI.xenditOnboardStatus() { (response, error) in
    guard error == nil else {
        print(error)
        return
    }

    if (response) {
        dump(response)
    }
}
```

### Parameters
This endpoint does not need any parameter.

### Return type

[**XenditOnboardStatusResponse**](XenditOnboardStatusResponse.md)

### Authorization

[BearerAuth](../README.md#BearerAuth)

### HTTP request headers

 - **Content-Type**: Not defined
 - **Accept**: application/json

[[Back to top]](#) [[Back to API list]](../README.md#documentation-for-api-endpoints) [[Back to Model list]](../README.md#documentation-for-models) [[Back to README]](../README.md)

