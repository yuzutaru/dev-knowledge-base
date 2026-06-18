# PhotographerOnboardingApi

All URIs are relative to *https://local.supabase.co/functions/v1*

| Method | HTTP request | Description |
|------------- | ------------- | -------------|
| [**stripeOnboard**](PhotographerOnboardingApi.md#stripeonboard) | **POST** /functions/v1/stripe-onboard | Start Stripe Express Connect onboarding |
| [**stripeOnboardStatus**](PhotographerOnboardingApi.md#stripeonboardstatus) | **POST** /functions/v1/stripe-onboard-status | Poll Stripe onboarding status |
| [**xenditOnboard**](PhotographerOnboardingApi.md#xenditonboardoperation) | **POST** /functions/v1/xendit-onboard | Register Xendit disbursement account |
| [**xenditOnboardStatus**](PhotographerOnboardingApi.md#xenditonboardstatus) | **POST** /functions/v1/xendit-onboard-status | Get Xendit onboarding status |



## stripeOnboard

> StripeOnboardResponse stripeOnboard()

Start Stripe Express Connect onboarding

### Example

```ts
import {
  Configuration,
  PhotographerOnboardingApi,
} from '';
import type { StripeOnboardRequest } from '';

async function example() {
  console.log("🚀 Testing  SDK...");
  const config = new Configuration({ 
    // Configure HTTP bearer authorization: BearerAuth
    accessToken: "YOUR BEARER TOKEN",
  });
  const api = new PhotographerOnboardingApi(config);

  try {
    const data = await api.stripeOnboard();
    console.log(data);
  } catch (error) {
    console.error(error);
  }
}

// Run the test
example().catch(console.error);
```

### Parameters

This endpoint does not need any parameter.

### Return type

[**StripeOnboardResponse**](StripeOnboardResponse.md)

### Authorization

[BearerAuth](../README.md#BearerAuth)

### HTTP request headers

- **Content-Type**: Not defined
- **Accept**: `application/json`


### HTTP response details
| Status code | Description | Response headers |
|-------------|-------------|------------------|
| **200** | Successful operation |  -  |
| **401** | Unauthorized |  -  |
| **403** | Forbidden |  -  |
| **500** | Internal Server Error |  -  |
| **502** | Bad Gateway |  -  |

[[Back to top]](#) [[Back to API list]](../README.md#api-endpoints) [[Back to Model list]](../README.md#models) [[Back to README]](../README.md)


## stripeOnboardStatus

> StripeOnboardStatusResponse stripeOnboardStatus()

Poll Stripe onboarding status

### Example

```ts
import {
  Configuration,
  PhotographerOnboardingApi,
} from '';
import type { StripeOnboardStatusRequest } from '';

async function example() {
  console.log("🚀 Testing  SDK...");
  const config = new Configuration({ 
    // Configure HTTP bearer authorization: BearerAuth
    accessToken: "YOUR BEARER TOKEN",
  });
  const api = new PhotographerOnboardingApi(config);

  try {
    const data = await api.stripeOnboardStatus();
    console.log(data);
  } catch (error) {
    console.error(error);
  }
}

// Run the test
example().catch(console.error);
```

### Parameters

This endpoint does not need any parameter.

### Return type

[**StripeOnboardStatusResponse**](StripeOnboardStatusResponse.md)

### Authorization

[BearerAuth](../README.md#BearerAuth)

### HTTP request headers

- **Content-Type**: Not defined
- **Accept**: `application/json`


### HTTP response details
| Status code | Description | Response headers |
|-------------|-------------|------------------|
| **200** | Successful operation |  -  |
| **401** | Unauthorized |  -  |
| **403** | Forbidden |  -  |
| **500** | Internal Server Error |  -  |
| **502** | Bad Gateway |  -  |

[[Back to top]](#) [[Back to API list]](../README.md#api-endpoints) [[Back to Model list]](../README.md#models) [[Back to README]](../README.md)


## xenditOnboard

> XenditOnboardResponse xenditOnboard(xenditOnboardRequest)

Register Xendit disbursement account

### Example

```ts
import {
  Configuration,
  PhotographerOnboardingApi,
} from '';
import type { XenditOnboardOperationRequest } from '';

async function example() {
  console.log("🚀 Testing  SDK...");
  const config = new Configuration({ 
    // Configure HTTP bearer authorization: BearerAuth
    accessToken: "YOUR BEARER TOKEN",
  });
  const api = new PhotographerOnboardingApi(config);

  const body = {
    // XenditOnboardRequest
    xenditOnboardRequest: ...,
  } satisfies XenditOnboardOperationRequest;

  try {
    const data = await api.xenditOnboard(body);
    console.log(data);
  } catch (error) {
    console.error(error);
  }
}

// Run the test
example().catch(console.error);
```

### Parameters


| Name | Type | Description  | Notes |
|------------- | ------------- | ------------- | -------------|
| **xenditOnboardRequest** | [XenditOnboardRequest](XenditOnboardRequest.md) |  | |

### Return type

[**XenditOnboardResponse**](XenditOnboardResponse.md)

### Authorization

[BearerAuth](../README.md#BearerAuth)

### HTTP request headers

- **Content-Type**: `application/json`
- **Accept**: `application/json`


### HTTP response details
| Status code | Description | Response headers |
|-------------|-------------|------------------|
| **200** | Successful operation |  -  |
| **400** | Bad Request |  -  |
| **401** | Unauthorized |  -  |
| **403** | Forbidden |  -  |
| **500** | Internal Server Error |  -  |
| **502** | Bad Gateway |  -  |

[[Back to top]](#) [[Back to API list]](../README.md#api-endpoints) [[Back to Model list]](../README.md#models) [[Back to README]](../README.md)


## xenditOnboardStatus

> XenditOnboardStatusResponse xenditOnboardStatus()

Get Xendit onboarding status

### Example

```ts
import {
  Configuration,
  PhotographerOnboardingApi,
} from '';
import type { XenditOnboardStatusRequest } from '';

async function example() {
  console.log("🚀 Testing  SDK...");
  const config = new Configuration({ 
    // Configure HTTP bearer authorization: BearerAuth
    accessToken: "YOUR BEARER TOKEN",
  });
  const api = new PhotographerOnboardingApi(config);

  try {
    const data = await api.xenditOnboardStatus();
    console.log(data);
  } catch (error) {
    console.error(error);
  }
}

// Run the test
example().catch(console.error);
```

### Parameters

This endpoint does not need any parameter.

### Return type

[**XenditOnboardStatusResponse**](XenditOnboardStatusResponse.md)

### Authorization

[BearerAuth](../README.md#BearerAuth)

### HTTP request headers

- **Content-Type**: Not defined
- **Accept**: `application/json`


### HTTP response details
| Status code | Description | Response headers |
|-------------|-------------|------------------|
| **200** | Successful operation |  -  |
| **401** | Unauthorized |  -  |
| **403** | Forbidden |  -  |
| **500** | Internal Server Error |  -  |
| **502** | Bad Gateway |  -  |

[[Back to top]](#) [[Back to API list]](../README.md#api-endpoints) [[Back to Model list]](../README.md#models) [[Back to README]](../README.md)

