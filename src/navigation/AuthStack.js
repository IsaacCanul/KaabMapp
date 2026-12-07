import React from "react";

import {
  createNativeStackNavigator,
} from "@react-navigation/native-stack";

import LoginScreen
  from "../screens/auth/LoginScreen";

import RegisterScreen
  from "../screens/auth/RegisterScreen";

import ForgotPasswordScreen
  from "../screens/auth/ForgotPasswordScreen";

import TermsScreen
  from "../screens/auth/TermsScreen";

import ResetPasswordScreen
  from "../screens/auth/ResetPasswordScreen";

import EmailVerificationPendingScreen
  from "../screens/auth/EmailVerificationPendingScreen";

import EmailVerifiedScreen
  from "../screens/auth/EmailVerifiedScreen";


const Stack = createNativeStackNavigator();


export default function AuthStack() {
  return (
    <Stack.Navigator
      initialRouteName="Login"
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Screen
        name="Login"
        component={LoginScreen}
      />

      <Stack.Screen
        name="Register"
        component={RegisterScreen}
      />

      <Stack.Screen
        name="Terms"
        component={TermsScreen}
      />

      <Stack.Screen
        name="ForgotPassword"
        component={ForgotPasswordScreen}
      />

      <Stack.Screen
        name="ResetPassword"
        component={ResetPasswordScreen}
      />

      <Stack.Screen
        name="EmailVerificationPending"
        component={EmailVerificationPendingScreen}
      />

      <Stack.Screen
        name="EmailVerified"
        component={EmailVerifiedScreen}
      />
    </Stack.Navigator>
  );
}