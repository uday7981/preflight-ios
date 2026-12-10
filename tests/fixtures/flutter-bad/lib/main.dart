import 'package:image_picker/image_picker.dart';
import 'package:in_app_purchase/in_app_purchase.dart';
import 'package:google_sign_in/google_sign_in.dart';

Future<void> pick() async {
  await ImagePicker().pickImage(source: ImageSource.camera);
  await InAppPurchase.instance.buyNonConsumable(purchaseParam: p);
  await GoogleSignIn().signIn();
}
const signUp = 'Create an account';
